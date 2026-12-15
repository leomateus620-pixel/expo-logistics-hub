-- Daily reception. All windows derive from PostgreSQL's civil clock in São Paulo.
-- The monthly denominator is the full RLS-visible set, not the conversational page.
CREATE FUNCTION public.fenasoja_ai_daily_month(_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  end_day date := date_trunc('month', statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
  start_day date := (end_day - interval '1 month')::date;
  result jsonb;
BEGIN
  IF (public.fenasoja_ai_scope(_org)->>'agenda')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501';
  END IF;
  -- Completion must be explicit. Never count a past due date, a venue reservation,
  -- a subevent or an invitation as a separate completed event.
  WITH events AS MATERIALIZED (
    SELECT DISTINCT e.id FROM public.cronograma_eventos e
    WHERE e.org_id=_org AND e.has_exact_date AND e.status='concluido'
      AND e.start_date>=start_day AND e.start_date<end_day
  ), links AS MATERIALIZED (
    SELECT e.id, c.id commission, c.nome,
      bool_or(l.relation_role='principal') AS main
    FROM events e JOIN public.cronograma_evento_comissoes l ON l.event_id=e.id AND l.org_id=_org
      JOIN public.commissions c ON c.id=l.commission_id AND c.org_id=l.org_id
    WHERE c.is_active AND NOT coalesce(c.is_legacy,false)
    GROUP BY e.id,c.id,c.nome
  ), rule AS (
    -- A principal ranking is meaningful only if the assignment is canonical
    -- throughout the linked cohort. Never mix two denominators in one ranking.
    SELECT NOT EXISTS (
      SELECT 1 FROM links GROUP BY id HAVING count(*) FILTER (WHERE main) <> 1
    ) AS primary_only
  ), counted AS (
    SELECT commission,nome,count(*) AS n FROM links CROSS JOIN rule
    WHERE NOT primary_only OR main GROUP BY commission,nome
  )
  SELECT jsonb_build_object(
    'from',start_day,'until',end_day,'total',(SELECT count(*) FROM events),
    'ranking',CASE WHEN primary_only THEN 'principal' ELSE 'participations' END,
    'leaders',coalesce((SELECT jsonb_agg(jsonb_build_object('name',left(nome,120),'count',n) ORDER BY nome,commission)
      FROM counted WHERE n=(SELECT max(n) FROM counted)),'[]'::jsonb)
  ) INTO result FROM rule;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily_month(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_month(uuid) TO authenticated;

-- A change is eligible only with history accessible to the caller. Return no
-- descriptions or snapshots. Confirm the latest logged state still agrees with
-- the visible record and skip changes that were subsequently undone.
CREATE FUNCTION public.fenasoja_ai_daily_agenda(_org uuid,_since timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  sc jsonb := public.fenasoja_ai_scope(_org);
  clock_local timestamp := statement_timestamp() AT TIME ZONE 'America/Sao_Paulo';
  result jsonb;
BEGIN
  IF sc IS NULL THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
  -- Mirror the authorized 'mine' filter of fenasoja_ai_agenda, plus
  -- fenasoja_ai_unit_agenda's explicit event links. One narrow projection
  -- across all memberships avoids N requests and the 64-result page.
  WITH units AS MATERIALIZED (
    SELECT (u->>'id')::uuid AS id FROM jsonb_array_elements(sc->'units') u
    WHERE (u->>'member')::boolean AND fenasoja_ai_private.unit_ok(_org,(u->>'id')::uuid)
  ), related AS MATERIALIZED (
    SELECT r.event_id FROM public.cronograma_evento_responsaveis r
      WHERE r.org_id=_org AND r.org_member_user_id=auth.uid() AND r.responsible_type='member'
    UNION
    SELECT s.parent_event_id FROM public.cronograma_subevento_responsaveis r
      JOIN public.cronograma_subeventos s ON s.id=r.subevent_id AND s.org_id=r.org_id
      WHERE r.org_id=_org AND r.org_member_user_id=auth.uid() AND r.responsible_type='member'
        AND s.status NOT IN ('cancelado','cancelled')
  ), upcoming AS MATERIALIZED (
    SELECT e.id,e.title,e.start_date,e.start_time,e.location,e.lock_version,
      (sc->>'agenda')::boolean AND (e.created_by_user_id=auth.uid() OR e.id IN (SELECT event_id FROM related)
        OR public.cronograma_location_watcher(auth.uid(),e.id)) AS personal
    FROM public.cronograma_eventos e
    WHERE e.org_id=_org AND e.has_exact_date AND e.status IN ('planejado','em_andamento','aguardando_responsavel')
      AND e.start_date BETWEEN clock_local::date AND '2028-12-31'::date
      AND (e.start_date>clock_local::date OR e.start_time>=clock_local::time)
  ), links AS MATERIALIZED (
    SELECT DISTINCT event_id,commission_id FROM public.cronograma_evento_comissoes
    WHERE org_id=_org AND commission_id IN (SELECT id FROM units)
  ), visible AS MATERIALIZED (
    SELECT e.*,NULL::uuid AS unit FROM upcoming e WHERE personal
    UNION ALL
    SELECT e.*,l.commission_id AS unit FROM upcoming e JOIN links l ON l.event_id=e.id
  ), changes AS (
    SELECT v.*, first_log.previous_value prior
    FROM visible v
    JOIN LATERAL (
      SELECT l.previous_value FROM public.cronograma_evento_logs l
      WHERE l.event_id=v.id AND l.entity_type='event' AND l.entity_id=v.id AND l.action='update'
        AND l.created_at>_since AND l.created_at<=statement_timestamp()
        AND l.previous_value->>'id'=v.id::text
      ORDER BY l.created_at,l.id LIMIT 1
    ) first_log ON TRUE
    WHERE _since IS NOT NULL AND v.start_date<=clock_local::date+7 AND EXISTS (
      SELECT FROM public.cronograma_evento_logs l
      WHERE l.event_id=v.id AND l.entity_type='event' AND l.entity_id=v.id AND l.action='update'
        AND l.created_at>_since AND l.created_at<=statement_timestamp()
        AND l.new_value->>'id'=v.id::text AND l.new_value->>'lock_version'=v.lock_version::text
        AND l.new_value->>'start_date'=v.start_date::text AND l.new_value->>'start_time'=v.start_time::text
        AND l.new_value->>'location' IS NOT DISTINCT FROM v.location
    )
  ), delta AS (
    SELECT DISTINCT ON (id) id,prior FROM changes
    WHERE (prior ?& ARRAY['start_date','start_time','location']) AND (
      prior->>'start_date' IS DISTINCT FROM start_date::text OR
      left(prior->>'start_time',5) IS DISTINCT FROM to_char(start_time,'HH24:MI') OR
      prior->>'location' IS DISTINCT FROM location)
  ), nearest AS (
    SELECT DISTINCT ON (unit) v.*,d.prior FROM visible v LEFT JOIN delta d ON d.id=v.id
    ORDER BY unit,(d.prior IS NOT NULL) DESC,start_date,start_time,id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'unit',unit,'title',left(title,180),'place',left(location,150),
    'date',start_date,'start',to_char(start_time,'HH24:MI'),
    'commissions',coalesce((SELECT jsonb_agg(left(c.nome,120) ORDER BY c.nome,c.id)
      FROM public.commissions c WHERE c.org_id=_org AND c.is_active AND NOT coalesce(c.is_legacy,false)
        AND c.id IN (SELECT l.commission_id FROM public.cronograma_evento_comissoes l
          WHERE l.org_id=_org AND l.event_id=e.id)),'[]'::jsonb),
    'change',CASE WHEN prior IS NOT NULL THEN jsonb_build_object(
      'before',CASE WHEN prior->>'start_date'=start_date::text THEN left(prior->>'start_time',5) END,
      'dateChanged',prior->>'start_date' IS DISTINCT FROM start_date::text,
      'placeChanged',prior->>'location' IS DISTINCT FROM location) END
  ) ORDER BY start_date,start_time,id,unit NULLS FIRST),'[]'::jsonb) INTO result FROM nearest e;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily_agenda(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_agenda(uuid,timestamptz) TO authenticated;

CREATE FUNCTION public.fenasoja_ai_daily_tasks(_org uuid,_commission uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  sc jsonb := public.fenasoja_ai_scope(_org);
  result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(sc->'units') u
    WHERE u->>'id'=_commission::text AND u->>'slug'='logistica-hotelaria-e-turismo' AND (u->>'member')::boolean
  ) OR NOT fenasoja_ai_private.unit_ok(_org,_commission) THEN
    RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501';
  END IF;
  WITH checklist AS MATERIALIZED (
    SELECT id,titulo,due_em,status FROM public.tasks
    WHERE org_id=_org AND cycle_year=2028 AND status IN ('pendente','concluida')
  ), priority AS (
    SELECT * FROM checklist WHERE status='pendente' ORDER BY due_em NULLS LAST,id LIMIT 1
  )
  SELECT jsonb_build_object(
    'total',(SELECT count(*) FROM checklist),'pending',(SELECT count(*) FROM checklist WHERE status='pendente'),
    'items',(SELECT jsonb_agg(left(t.titulo,100) ORDER BY t.due_em NULLS LAST,t.id)
      FROM (SELECT id,titulo,due_em FROM checklist WHERE status='pendente' ORDER BY due_em NULLS LAST,id LIMIT 5) t),
    'title',left(titulo,140),'date',(due_em AT TIME ZONE 'America/Sao_Paulo')::date,
    'time',to_char(due_em AT TIME ZONE 'America/Sao_Paulo','HH24:MI')
  ) INTO result FROM priority;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily_tasks(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_tasks(uuid,uuid) TO authenticated;

-- The dashboard's signature selector and order-wide documents are private.
-- Do not grant them to the client. Accept no project, period or identifier of
-- a sale. Return counts only, with a separate gate on the document count.
CREATE FUNCTION public.fenasoja_ai_daily_sales(_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  sc jsonb := public.fenasoja_ai_scope(_org);
  project uuid := (sc->>'project')::uuid;
  local_now timestamp := statement_timestamp() AT TIME ZONE 'America/Sao_Paulo';
  monday timestamp := date_trunc('week',local_now);
  week_start timestamptz := monday AT TIME ZONE 'America/Sao_Paulo';
  previous_start timestamptz := (monday-interval '7 days') AT TIME ZONE 'America/Sao_Paulo';
  previous_end timestamptz := (local_now-interval '7 days') AT TIME ZONE 'America/Sao_Paulo';
  documents boolean;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR project IS NULL OR
     ((sc->>'map')::boolean AND (sc->>'analytics')::boolean AND (sc->>'sales')::boolean) IS NOT TRUE OR
     NOT EXISTS (SELECT 1 FROM public.map_projects p WHERE p.org_id=_org AND p.id=project AND NOT p.is_archived)
  THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM public._commercial_analytics_access(project);
  documents := public.map_has_explicit_capability(_org,'map.manage_contracts');
  -- Same project, cession and package rules as fenasoja_ai_map(inventory).
  WITH base AS MATERIALIZED (
    SELECT l.id,l.commercial_package_role,l.commercial_package_principal_lot_id,
      CASE WHEN l.cession_id IS NOT NULL THEN 'CEDED' ELSE l.status::text END AS status
    FROM public.commercial_lots l
    JOIN public.map_entities e ON e.id=l.entity_id AND e.project_id=l.project_id
    WHERE l.project_id=project AND l.archived_at IS NULL AND NOT e.is_archived
  ), eligible AS MATERIALIZED (
    SELECT id,status FROM base b WHERE status NOT IN ('CEDED','UNAVAILABLE')
      AND (commercial_package_role IS DISTINCT FROM 'COMPONENT' OR status IN ('SOLD','SALE_OPEN'))
      AND id NOT IN (SELECT commercial_package_principal_lot_id FROM base
        WHERE commercial_package_role='COMPONENT' AND status IN ('SOLD','SALE_OPEN')
          AND commercial_package_principal_lot_id IS NOT NULL)
  ), signatures AS MATERIALIZED (
    SELECT order_id,completed_at,exclusion FROM public._commercial_signature_rows(project)
  ), confirmed AS MATERIALIZED (
    -- The first completed signature cycle is canonical. A revision must not
    -- retroactively add spaces to that confirmation or move it into this week.
    SELECT s.order_id,s.completed_at,i.lot_id,i.sale_id
    FROM signatures s
    JOIN public.lot_sale_orders o ON o.id=s.order_id AND o.project_id=project
    JOIN public.commercial_signature_completions cycle
      ON cycle.order_id=o.id AND cycle.project_id=project AND cycle.cycle=1
    JOIN public.lot_sale_order_items i ON i.order_id=o.id AND i.id=ANY(cycle.item_ids)
    JOIN eligible l ON l.id=i.lot_id
    WHERE s.exclusion IS NULL AND o.reverted_at IS NULL AND i.contract_state='SIGNED' AND l.status='SOLD'
      AND (s.completed_at BETWEEN week_start AND statement_timestamp()
        OR s.completed_at BETWEEN previous_start AND previous_end)
  ), current_week AS MATERIALIZED (
    SELECT * FROM confirmed WHERE completed_at>=week_start
  )
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'project',project,'from',monday::date,'day',local_now::date,
    'sales',(SELECT count(DISTINCT order_id) FROM current_week),
    'spaces',(SELECT count(DISTINCT lot_id) FROM current_week),
    'previous',(SELECT count(DISTINCT order_id) FROM confirmed WHERE completed_at<=previous_end),
    'opened',(SELECT count(DISTINCT n.id) FROM public.lot_negotiations n JOIN eligible l ON l.id=n.lot_id
      WHERE n.created_at BETWEEN week_start AND statement_timestamp() AND n.status<>'CANCELLED'),
    'contracts',CASE WHEN documents THEN (
      SELECT count(DISTINCT c.id) FROM public.lot_contracts c
      WHERE c.is_active AND EXISTS (
        SELECT 1 FROM current_week w WHERE
          (c.scope='LOT' AND c.lot_id=w.lot_id AND c.sale_id=w.sale_id) OR
          (c.scope='ORDER_ITEMS' AND c.order_id=w.order_id AND EXISTS (
            SELECT 1 FROM public.lot_contract_lots cl WHERE cl.contract_id=c.id AND cl.lot_id=w.lot_id
              AND cl.removed_at IS NULL))
      )
    ) END
  )) INTO result
  -- An unproven or corrupt recent signature cannot establish a zero, a date
  -- or a trend. Suppress the movements without suppressing the inventory.
  WHERE NOT EXISTS (
    SELECT FROM signatures s JOIN public.lot_sale_order_items i ON i.order_id=s.order_id
    JOIN eligible l ON l.id=i.lot_id
    WHERE s.exclusion IN ('UNPROVEN_COMPLETION','INVALID_TIMESTAMP')
      AND i.contract_state='SIGNED' AND (i.signed_at IS NULL OR i.signed_at>=previous_start)
  );
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily_sales(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_sales(uuid) TO authenticated;
