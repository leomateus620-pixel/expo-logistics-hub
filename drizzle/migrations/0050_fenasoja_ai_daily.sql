DO $deploy$
DECLARE
  source constant text := $src$-- Daily delivery. Apply via the generated Drizzle migration, never both ledgers.
-- Private editorial bindings are provisioned separately after identity review.
CREATE TABLE fenasoja_ai_private.daily_bindings (
  actor uuid NOT NULL, org uuid NOT NULL,
  persona text NOT NULL CHECK (persona IN
    ('zelia','cleo','leonardo','fernanda','fabiano','djeison','roque','cassio','eduardo','tina')),
  external boolean NOT NULL DEFAULT false,
  PRIMARY KEY (actor,org), UNIQUE (org,persona),
  FOREIGN KEY (org,actor) REFERENCES public.org_members(org_id,user_id) ON DELETE CASCADE
);
-- The first confirmed frame survives the short delivery history, across organizations.
CREATE TABLE fenasoja_ai_private.daily_debut (
  actor uuid PRIMARY KEY, first_day date NOT NULL
);
CREATE TABLE fenasoja_ai_private.daily_deliveries (
  actor uuid NOT NULL, civil_day date NOT NULL,
  org uuid, session_id uuid NOT NULL,
  attempt_hash bytea NOT NULL, lease uuid NOT NULL, scope_hash bytea NOT NULL,
  expires_at timestamptz NOT NULL, authorized_at timestamptz, presented_at timestamptz,
  audio_at timestamptz, interrupted_at timestamptz,
  theme text, variant smallint, version smallint NOT NULL DEFAULT 1,
  PRIMARY KEY (actor,civil_day),
  CHECK (authorized_at IS NOT NULL OR
    (presented_at IS NULL AND audio_at IS NULL AND interrupted_at IS NULL)),
  CHECK (authorized_at IS NULL OR (theme IS NOT NULL AND variant IS NOT NULL))
);
CREATE INDEX daily_retention ON fenasoja_ai_private.daily_deliveries(civil_day);
REVOKE ALL ON fenasoja_ai_private.daily_bindings,fenasoja_ai_private.daily_debut,
  fenasoja_ai_private.daily_deliveries FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE fenasoja_ai_private.daily_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE fenasoja_ai_private.daily_debut ENABLE ROW LEVEL SECURITY;
ALTER TABLE fenasoja_ai_private.daily_deliveries ENABLE ROW LEVEL SECURITY;

-- A caller cannot update the tables, supply a recipient or date, or inspect another
-- user's state. The private helper runs after the public invoker has resolved RLS.
CREATE FUNCTION fenasoja_ai_private.daily_transition(
  _org uuid,_mode text,_attempt uuid,_lease uuid,_theme text,_variant integer,_scope_hash bytea
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='2s' AS $daily$
DECLARE
  u uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  t timestamptz;
  d date;
  a bytea := sha256(uuid_send(_attempt));
  fingerprint bytea;
  p fenasoja_ai_private.daily_bindings;
  r fenasoja_ai_private.daily_deliveries;
  history jsonb;
  previous timestamptz;
  first_time boolean;
  no constant jsonb := '{"ok":false}';
  yes constant jsonb := '{"ok":true}';
BEGIN
  IF u IS NULL OR sid IS NULL OR _scope_hash IS NULL
     OR coalesce((public.fenasoja_session_status()->>'remaining_ms')::numeric,0)<=0
     OR (_org IS NOT NULL AND NOT public.is_org_member(u,_org))
  THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
  IF _mode IS NULL OR _mode NOT IN
       ('reserve','consume','abandon','presented','audio','interrupted','check','manual')
     OR (_mode<>'manual' AND _attempt IS NULL)
     OR (_mode NOT IN ('manual','reserve') AND _lease IS NULL)
     OR (_mode='consume' AND (_theme IS NULL OR _theme NOT IN
       ('agenda','change','checklist','stock','progress','closing','invite','commercial','venue','summit','news','executive')
       OR _variant IS NULL OR _variant NOT BETWEEN 0 AND 15))
  THEN RAISE EXCEPTION 'AI_DAILY_INPUT' USING ERRCODE='22023'; END IF;

  -- Serialize only this actor. Re-read the clock after waiting for another session.
  PERFORM pg_advisory_xact_lock(hashtextextended('ai-daily:'||u,0));
  SELECT * INTO p FROM fenasoja_ai_private.daily_bindings WHERE actor=u AND org=_org FOR SHARE;
  fingerprint := sha256(_scope_hash || convert_to(jsonb_build_array(p.persona,p.external)::text,'UTF8'));
  t := clock_timestamp();
  d := (t AT TIME ZONE 'America/Sao_Paulo')::date;

  IF _mode='reserve' AND _lease IS NOT NULL THEN
    -- Preparing to consume an existing lease must not create a row on a new
    -- date or reclaim a slot after a different attempt expired.
    SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
      AND attempt_hash=a AND lease=_lease AND scope_hash=fingerprint
      AND expires_at>t AND authorized_at IS NULL;
    IF NOT FOUND THEN RETURN no; END IF;
  ELSIF _mode='reserve' THEN
    -- Retry of a live attempt returns the same lease without extending it. A takeover
    -- always issues a fresh nonce. A late consume cannot use an earlier reservation.
    INSERT INTO fenasoja_ai_private.daily_deliveries AS current_receipt
      (actor,civil_day,org,session_id,attempt_hash,lease,scope_hash,expires_at)
    VALUES (u,d,_org,sid,a,gen_random_uuid(),fingerprint,t+interval '30 seconds')
    ON CONFLICT (actor,civil_day) DO UPDATE SET
      org=excluded.org, session_id=excluded.session_id, attempt_hash=excluded.attempt_hash,
      lease=excluded.lease, scope_hash=excluded.scope_hash, expires_at=excluded.expires_at
    WHERE current_receipt.authorized_at IS NULL AND current_receipt.expires_at<=t
      AND current_receipt.attempt_hash<>a
    RETURNING * INTO r;
    IF NOT FOUND THEN
      SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
      WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
        AND attempt_hash=a AND scope_hash=fingerprint AND expires_at>t AND authorized_at IS NULL;
      IF NOT FOUND THEN RETURN no; END IF;
    ELSE
      DELETE FROM fenasoja_ai_private.daily_deliveries WHERE ctid IN (
        SELECT ctid FROM fenasoja_ai_private.daily_deliveries WHERE civil_day<d-34
        ORDER BY civil_day LIMIT 64 FOR UPDATE SKIP LOCKED
      );
    END IF;
  ELSIF _mode<>'manual' THEN
    SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
      AND attempt_hash=a AND lease=_lease AND scope_hash=fingerprint FOR UPDATE;
    IF NOT FOUND THEN RETURN no; END IF;
    IF _mode='consume' THEN
      t := clock_timestamp();
      UPDATE fenasoja_ai_private.daily_deliveries
      SET authorized_at=t,theme=_theme,variant=_variant
      WHERE actor=u AND civil_day=(t AT TIME ZONE 'America/Sao_Paulo')::date
        AND lease=_lease AND authorized_at IS NULL AND expires_at>t;
      RETURN jsonb_build_object('ok',FOUND);
    END IF;
    IF _mode='abandon' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET expires_at=least(t,expires_at)
      WHERE actor=u AND civil_day=d AND authorized_at IS NULL;
      RETURN jsonb_build_object('ok',FOUND);
    END IF;
    IF r.authorized_at IS NULL THEN RETURN no; END IF;
    IF _mode='presented' THEN
      IF r.presented_at IS NULL THEN
        UPDATE fenasoja_ai_private.daily_deliveries SET presented_at=t WHERE actor=u AND civil_day=d;
        INSERT INTO fenasoja_ai_private.daily_debut(actor,first_day) VALUES (u,d)
        ON CONFLICT (actor) DO NOTHING;
      END IF;
      RETURN yes;
    ELSIF _mode='audio' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET audio_at=t WHERE actor=u AND civil_day=d AND audio_at IS NULL;
      RETURN yes;
    ELSIF _mode='interrupted' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET interrupted_at=t WHERE actor=u AND civil_day=d AND interrupted_at IS NULL;
      RETURN yes;
    END IF;
  END IF;

  -- Today's acknowledgement must not change the authenticated card during a check.
  first_time := _mode<>'manual' AND NOT EXISTS (
    SELECT FROM fenasoja_ai_private.daily_debut WHERE actor=u AND first_day<d
  );
  SELECT max(presented_at), coalesce(jsonb_agg(jsonb_build_object(
    'theme',theme,'variant',variant) ORDER BY civil_day DESC),'[]'::jsonb)
  INTO previous,history FROM (
    SELECT civil_day,presented_at,theme,variant FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND org IS NOT DISTINCT FROM _org AND civil_day BETWEEN d-34 AND d-1
      AND presented_at IS NOT NULL ORDER BY civil_day DESC LIMIT 7
  ) recent;
  RETURN jsonb_build_object('ok',true,'date',d,'lease',r.lease,'first',first_time,
    'persona',p.persona,'external',coalesce(p.external,false),'lastPresented',previous,'recent',history);
END $daily$;
REVOKE ALL ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) TO authenticated;

-- The same RLS-restricted scope as an ordinary turn, including live session checks.
-- A missing membership is denied. An explicitly unscoped session gets no binding.
CREATE FUNCTION public.fenasoja_ai_daily(
  _org uuid,_mode text,_attempt uuid DEFAULT NULL,_lease uuid DEFAULT NULL,
  _theme text DEFAULT NULL,_variant integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $daily$
DECLARE scope jsonb := public.fenasoja_ai_scope(_org);
BEGIN
  IF _org IS NOT NULL AND scope IS NULL THEN
    RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN fenasoja_ai_private.daily_transition(_org,_mode,_attempt,_lease,_theme,_variant,
    sha256(convert_to(coalesce(scope::text,'null'),'UTF8')));
END $daily$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) TO authenticated;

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

NOTIFY pgrst, 'reload schema';
$src$;
  expected constant text := '02ca306ebc21fdf4feb3ce1cb766f1d905ac82d8a992b4f816b3777162fc864d';
  previous text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-ai-20261215070000',0));
  IF encode(sha256(convert_to(source,'UTF8')),'hex') <> expected THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH';
  END IF;
  IF NOT EXISTS (SELECT FROM drizzle.__drizzle_migrations WHERE created_at=1797149370282 AND hash='8f32b6533f28fc6a07b66b2827d55cb7c95d8d9abde147debe541de781509427')
    OR NOT EXISTS (SELECT FROM drizzle.__drizzle_migrations WHERE created_at=1797179134548 AND hash='0d512e91294e8628f472c87304cb6fa335239a5e5568be84fac529245b334a77')
    OR to_regprocedure('public.fenasoja_ai_scope(uuid)') IS NULL
    OR NOT EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version='20261213063000'
      AND encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex')='d0174748bb937ad03360fb6b2d99a857683e153148835657b8863748bd896479')
  THEN RAISE EXCEPTION 'FENASOJA_AI_0049_REQUIRED'; END IF;
  SELECT encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex') INTO previous
    FROM supabase_migrations.schema_migrations WHERE version='20261215070000';
  IF FOUND THEN
    IF previous IS DISTINCT FROM expected OR to_regprocedure('public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer)') IS NULL THEN
      RAISE EXCEPTION 'FENASOJA_AI_DAILY_MIGRATION_CONFLICT';
    END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
  VALUES ('20261215070000','fenasoja_ai_daily',ARRAY[source]);
END $deploy$;
