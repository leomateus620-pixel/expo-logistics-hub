-- Only technical receipts and bounded counters. No audio, prompt, draft or business copy.
CREATE SCHEMA fenasoja_ai_private;
REVOKE ALL ON SCHEMA fenasoja_ai_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA fenasoja_ai_private TO authenticated;

CREATE TABLE fenasoja_ai_private.audit (
  actor uuid NOT NULL, org uuid, correlation uuid NOT NULL, operation text NOT NULL,
  outcome text NOT NULL, resource uuid, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON fenasoja_ai_private.audit FROM PUBLIC, anon, authenticated;
ALTER TABLE fenasoja_ai_private.audit ENABLE ROW LEVEL SECURITY;
CREATE INDEX ai_actor_time ON fenasoja_ai_private.audit (actor,created_at);
CREATE INDEX ai_org_time ON fenasoja_ai_private.audit (org,created_at);
CREATE INDEX ai_retention ON fenasoja_ai_private.audit (created_at);

-- Technical quota is serialized across isolates. Only the caller can spend their allowance.
CREATE FUNCTION public.fenasoja_ai_audit(_org uuid,_turn uuid,_operation text,_outcome text,_resource uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); t timestamptz:=clock_timestamp(); n int; daily int; org_count int;
BEGIN
 IF u IS NULL OR _turn IS NULL OR _operation IS NULL OR _outcome IS NULL
   OR _operation NOT IN ('turn','voice','speech','interpret','agenda','venue','commercial','unit','finance','history','menu','event','help','check')
   OR _outcome NOT IN ('begin','answered','empty','denied','unavailable','clarify','review','cancelled','created','expired','error')
   OR (_org IS NOT NULL AND NOT public.is_org_member(u,_org))
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ai-budget:'||u,0));
 IF _org IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended('ai-budget-org:'||_org,0)); END IF;
 SELECT count(*) FILTER(WHERE created_at>t-interval '1 minute'),count(*) FILTER(WHERE operation=_operation AND outcome='begin')
 INTO n,daily FROM fenasoja_ai_private.audit WHERE actor=u AND created_at>t-interval '24 hours';
 IF n >= 120 THEN RETURN false; END IF;
 IF _outcome='begin' THEN
   SELECT count(*) INTO org_count FROM fenasoja_ai_private.audit
     WHERE org=_org AND created_at>t-interval '1 minute' AND outcome='begin';
   IF org_count>=480 OR daily >= (CASE _operation WHEN 'voice' THEN 24 WHEN 'speech' THEN 180
     WHEN 'interpret' THEN 50 ELSE 1500 END) THEN RETURN false; END IF;
   IF _operation='voice' AND EXISTS(SELECT FROM fenasoja_ai_private.audit WHERE actor=u
     AND operation='voice' AND outcome='begin' AND created_at>t-interval '10 seconds') THEN RETURN false; END IF;
 END IF;
 INSERT INTO fenasoja_ai_private.audit(actor,org,correlation,operation,outcome,resource) VALUES(u,_org,_turn,_operation,_outcome,_resource);
 DELETE FROM fenasoja_ai_private.audit WHERE ctid IN
   (SELECT ctid FROM fenasoja_ai_private.audit WHERE created_at<t-interval '30 days' LIMIT 32);
 DELETE FROM fenasoja_ai_private.proposals WHERE request_id IN
   (SELECT request_id FROM fenasoja_ai_private.proposals WHERE expires_at<t-interval '24 hours' LIMIT 32);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_audit(uuid,uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_audit(uuid,uuid,text,text,uuid) TO authenticated;

-- Enumerate personal capabilities using the same restricted-operator rule as the Portal.
CREATE FUNCTION public.fenasoja_ai_scope(_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); m public.org_members; caps text[]; broad boolean; admin_area boolean;
BEGIN
 IF u IS NULL OR (public.fenasoja_session_status()->>'remaining_ms')::numeric IS NULL
    OR (public.fenasoja_session_status()->>'remaining_ms')::numeric<=0
 THEN RAISE EXCEPTION 'AI_SESSION' USING ERRCODE='PT401'; END IF;
 IF _org IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO STRICT m FROM public.org_members WHERE user_id=u AND org_id=_org AND is_active;
 SELECT coalesce(array_agg(DISTINCT capability ORDER BY capability),'{}') INTO caps
   FROM public.user_capabilities WHERE user_id=u AND org_id=_org;
 broad:=m.role IN ('admin','gestor') OR (m.role='operador' AND NOT ('restricted_scope'=ANY(caps))) OR 'full_access'=ANY(caps);
 admin_area:=m.role IN ('admin','gestor') OR caps && ARRAY['admin_access','full_access'];
 RETURN jsonb_build_object(
   'name',m.nome_exibicao,'caps',caps,'full',broad,'admin',admin_area,
   'agenda',broad OR 'cronograma_eventos_access'=ANY(caps),
   'write',_org IN (SELECT public.cronograma_writer_org_ids()),
   'map',(broad OR 'map.view'=ANY(caps)) AND public.can_view_commercial_map(_org),
   'analytics',public.map_has_explicit_capability(_org,'map.analytics.view'),
   'sales',public.map_has_explicit_capability(_org,'map.manage_sales'),
   'finance',public.financial_can(_org,'financial_access'),
   'venue',coalesce((public.venue_get_permissions(_org)->>'venue_events_access')::boolean,false),
   'president',public.president_map_scopes(_org),
   'units',coalesce((WITH mine AS MATERIALIZED (
     SELECT DISTINCT r.commission_id FROM public.commission_responsibles r
       JOIN public.commission_people p ON p.org_id=r.org_id AND p.id=r.person_id
     WHERE p.user_id=u AND r.org_id=_org AND r.active AND r.responsible_type='pessoa'
   ) SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.nome,'slug',c.slug,
     'member',c.id IN (SELECT commission_id FROM mine),
     'manage',c.id IN (SELECT public.cronograma_managed_commission_ids())) ORDER BY c.id)
   FROM public.commissions c WHERE c.org_id=_org AND c.is_active AND NOT coalesce(c.is_legacy,false) AND c.slug IS NOT NULL),'[]')
 );
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_scope(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_scope(uuid) TO authenticated;

-- Public institutional subset of the reviewed seed. The original worker history and executor
-- have no grants or dependencies here. Keep the KB's ranking and citation policy.
CREATE FUNCTION public.fenasoja_ai_history(_query text,_year integer DEFAULT NULL,_context jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY h.score DESC,h.entry_id),'[]')
 FROM public.workers_search_kb(_query,_year,'fenasoja',5,_context || jsonb_build_object('subject','fenasoja','as_of',(now() at time zone 'America/Sao_Paulo')::date::text)) h
 JOIN public.kb_entries e ON e.id=h.entry_id AND e.kb_version=h.kb_version
 WHERE auth.uid() IS NOT NULL AND e.kb='fenasoja' AND e.managed_by='fenasoja-kb-seed'
   AND e.status IN ('confirmado','conflito') AND e.dynamic_instructions IS NULL
   AND jsonb_array_length(e.sources)>0 AND (_year IS NULL OR e.edition_year=_year);
$$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_history(text,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_history(text,integer,jsonb) TO authenticated;

-- Use civil dates in the fair's time zone. The last boundary is exclusive.
-- RLS remains in force on events, subevents and their relationships.
CREATE FUNCTION public.fenasoja_ai_agenda(_org uuid,_from date,_until date,_filter text,
  _period text DEFAULT 'day',_event uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); result jsonb;
BEGIN
 IF NOT coalesce((public.fenasoja_ai_scope(_org)->>'agenda')::boolean,false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 IF _filter NOT IN ('mine','responsible','created','added') OR _period NOT IN ('day','afternoon','morning')
    OR _from IS NULL OR _until IS NULL OR _until<=_from OR _until-_from>1096
 THEN RAISE EXCEPTION 'AI_RANGE' USING ERRCODE='22023'; END IF;
 WITH mine AS MATERIALIZED (
   SELECT r.event_id, r.created_at, NULL::text AS sub_title FROM public.cronograma_evento_responsaveis r
     WHERE r.org_id=_org AND r.org_member_user_id=u AND r.responsible_type='member'
   UNION ALL
   SELECT s.parent_event_id,r.created_at,s.title FROM public.cronograma_subevento_responsaveis r
     JOIN public.cronograma_subeventos s ON s.id=r.subevent_id AND s.org_id=r.org_id
     WHERE r.org_id=_org AND r.org_member_user_id=u AND r.responsible_type='member'
       AND s.status NOT IN ('cancelado','cancelled')
 ), linked AS MATERIALIZED (
    SELECT event_id,min(created_at) first_link,
      bool_or(created_at>=(_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
         AND created_at<(_until::timestamp AT TIME ZONE 'America/Sao_Paulo')) recent,
      array_agg(DISTINCT sub_title) FILTER (WHERE sub_title IS NOT NULL) sub_titles
    FROM mine GROUP BY event_id
 ), candidates AS (
   SELECT e.id,e.title,e.status,e.location,e.start_date,e.end_date,e.start_time,e.end_time,e.event_time,
     e.description,e.has_exact_date,m.sub_titles,
     e.start_date+coalesce(e.start_time,time '00:00') start_at,
     coalesce(e.end_date,e.start_date)+coalesce(e.end_time,time '24:00')+
       CASE WHEN coalesce(e.end_date,e.start_date)=e.start_date AND e.end_time<e.start_time
        THEN interval '1 day' ELSE interval '0' END end_at
   FROM public.cronograma_eventos e LEFT JOIN linked m ON m.event_id=e.id
   WHERE e.org_id=_org AND (_event IS NULL OR e.id=_event)
     AND CASE _filter WHEN 'responsible' THEN m.event_id IS NOT NULL
         WHEN 'created' THEN e.created_by_user_id=u
         WHEN 'added' THEN m.recent OR (e.created_by_user_id=u AND
           e.created_at>=(_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
           AND e.created_at<(_until::timestamp AT TIME ZONE 'America/Sao_Paulo'))
         ELSE e.created_by_user_id=u OR m.event_id IS NOT NULL OR public.cronograma_location_watcher(u,e.id) END
 ), visible AS (
   SELECT * FROM candidates c WHERE _event IS NOT NULL OR _filter='added' OR (
     c.has_exact_date AND c.status NOT IN ('cancelado','cancelled','adiado','postponed')
     AND c.start_at < _until::timestamp - CASE WHEN _period='morning' THEN interval '12 hours' ELSE interval '0' END
     AND c.end_at > _from::timestamp + CASE WHEN _period='afternoon' THEN interval '12 hours' ELSE interval '0' END)
 ), page AS (
   SELECT * FROM visible ORDER BY start_at NULLS LAST,id LIMIT 64
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM visible),'rows',coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'title',left(p.title,180),'date',p.start_date,'endDate',p.end_date,
    'start',left(p.start_time::text,5),'end',left(p.end_time::text,5),
    'timeLabel',left(p.event_time,60),'place',left(p.location,150),
    'status',p.status,'description',left(p.description,360),'subevents',coalesce(p.sub_titles[1:6],'{}'),
    'people',coalesce((SELECT jsonb_agg(left(r.name_snapshot,120) ORDER BY r.is_primary DESC,r.id)
     FROM public.cronograma_evento_responsaveis r WHERE r.event_id=p.id AND r.org_id=_org),'[]')
 ) ORDER BY p.start_at NULLS LAST,p.id),'[]')) INTO result FROM page p;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_agenda(uuid,date,date,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_agenda(uuid,date,date,text,text,uuid) TO authenticated;

CREATE TABLE fenasoja_ai_private.proposals (
 actor uuid NOT NULL, org uuid NOT NULL, session_id uuid NOT NULL, request_id uuid PRIMARY KEY,
 fingerprint bytea NOT NULL, revision integer NOT NULL CHECK(revision>0), warnings bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 cancelled boolean NOT NULL DEFAULT false, event_id uuid, saved_version bigint, forwarded boolean
);
REVOKE ALL ON fenasoja_ai_private.proposals FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON fenasoja_ai_private.proposals TO authenticated;
GRANT UPDATE(cancelled,event_id,saved_version,forwarded) ON fenasoja_ai_private.proposals TO authenticated;
ALTER TABLE fenasoja_ai_private.proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_session_proposals ON fenasoja_ai_private.proposals TO authenticated
 USING (actor=(SELECT auth.uid()) AND session_id=(SELECT (auth.jwt()->>'session_id')::uuid)
    AND org IN (SELECT public.cronograma_member_org_ids()))
 WITH CHECK (actor=(SELECT auth.uid()) AND session_id=(SELECT (auth.jwt()->>'session_id')::uuid)
    AND org IN (SELECT public.cronograma_member_org_ids()));
CREATE INDEX ai_session_proposals ON fenasoja_ai_private.proposals(actor,org,session_id,created_at);
CREATE INDEX ai_proposal_expiry ON fenasoja_ai_private.proposals(expires_at);

-- A single transaction owns the claim, official save, relationship checks and receipt.
-- Only an opaque digest is stored. An edited card has a new request and revision.
CREATE FUNCTION public.fenasoja_ai_event(_org uuid,_request uuid,_revision int,_mode text,_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  u uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
  p fenasoja_ai_private.proposals; payload jsonb; origin uuid; d date; a time; b time;
  t timestamp:=clock_timestamp() AT TIME ZONE 'America/Sao_Paulo';
  conflicts text; alert boolean:=false; warning bytea; digest bytea; result jsonb;
  eid uuid; v bigint; item jsonb; scope jsonb; receipt jsonb;
BEGIN
 scope:=public.fenasoja_ai_scope(_org);
 IF scope IS NULL OR sid IS NULL OR _request IS NULL OR _revision IS NULL OR _revision<1
    OR _mode IS NULL OR _mode NOT IN ('prepare','confirm','verify','cancel')
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ai-proposal:'||u||':'||sid,0));
 SELECT * INTO p FROM fenasoja_ai_private.proposals
 WHERE request_id=_request AND org=_org AND actor=u AND session_id=sid FOR UPDATE;
 IF p.request_id IS NOT NULL AND p.revision<>_revision THEN RAISE EXCEPTION 'AI_CHANGED' USING ERRCODE='22023'; END IF;
 IF p.event_id IS NOT NULL THEN
   IF _mode IN ('prepare','confirm') AND p.fingerprint IS DISTINCT FROM sha256(convert_to(_input::text,'UTF8'))
   THEN RAISE EXCEPTION 'AI_CHANGED' USING ERRCODE='22023'; END IF;
   PERFORM 1 FROM public.cronograma_eventos e WHERE e.org_id=_org AND e.id=p.event_id AND e.created_by_user_id=u
     AND e.source_key='fenasoja-ai-'||_request AND e.lock_version>=p.saved_version;
   IF NOT FOUND THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
   RETURN jsonb_build_object('state','created','id',p.event_id,'version',p.saved_version,'forwarded',p.forwarded);
 END IF;
 IF _mode='cancel' THEN
   UPDATE fenasoja_ai_private.proposals SET cancelled=true WHERE request_id=p.request_id;
   RETURN '{"state":"cancelled"}';
 END IF;
 IF p.cancelled OR p.expires_at<=clock_timestamp() OR (_mode<>'prepare' AND p.request_id IS NULL)
 THEN RETURN '{"state":"expired"}'; END IF;
 IF _mode='verify' THEN RETURN jsonb_build_object('state','pending','expires',p.expires_at); END IF;
 IF jsonb_typeof(_input) IS DISTINCT FROM 'object' OR _input - ARRAY['org_id','request_id','source_key',
    'title','start_date','start_time','end_time','event_time','source_year','has_exact_date','location','location_code',
    'origin_commission_id','commission_slug','commission_name','commissions','responsibles','responsible_name',
    'notify_all_commission_members','category','event_type','priority','status'] <> '{}'::jsonb
    OR _input->>'org_id' IS DISTINCT FROM _org::text OR _input->>'request_id' IS DISTINCT FROM _request::text
    OR _input->>'source_key' IS DISTINCT FROM 'fenasoja-ai-'||_request
    OR _input->'notify_all_commission_members' IS DISTINCT FROM 'false'::jsonb
    OR _input->'has_exact_date' IS DISTINCT FROM 'true'::jsonb
    OR _input->>'status' IS DISTINCT FROM 'planejado' OR _input->>'event_type' IS DISTINCT FROM 'reuniao'
    OR _input->>'priority' IS DISTINCT FROM 'media' OR length(btrim(coalesce(_input->>'title',''))) NOT BETWEEN 3 AND 160
    OR length(btrim(coalesce(_input->>'location',''))) NOT BETWEEN 1 AND 150
    OR jsonb_typeof(_input->'responsibles') IS DISTINCT FROM 'array' OR jsonb_array_length(_input->'responsibles')>12
    OR jsonb_typeof(_input->'commissions') IS DISTINCT FROM 'array' OR jsonb_array_length(_input->'commissions')>8
 THEN RAISE EXCEPTION 'AI_FIELDS' USING ERRCODE='22023'; END IF;
 payload:=_input;
 d:=(payload->>'start_date')::date; a:=(payload->>'start_time')::time; b:=(payload->>'end_time')::time;
 origin:=(payload->>'origin_commission_id')::uuid;
 IF d IS NULL OR a IS NULL OR b IS NULL OR a>=b OR d+a<=t OR extract(year FROM d) NOT BETWEEN 2026 AND 2028
    OR (payload->>'source_year')::int IS DISTINCT FROM extract(year FROM d)::int
 THEN RAISE EXCEPTION 'AI_INTERVAL' USING ERRCODE='22023'; END IF;
 IF (origin IS NULL AND NOT ((scope->>'agenda')::boolean AND (scope->>'write')::boolean))
    OR (origin IS NOT NULL AND NOT public.cronograma_unit_can_manage(u,origin))
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM agenda_private.require_event_writer(payload);
 PERFORM agenda_private.validate_event_selection(payload);
 FOR item IN SELECT value FROM jsonb_array_elements(payload->'responsibles') LOOP
    IF NOT EXISTS(SELECT FROM public.commission_people cp
       JOIN public.commission_responsibles r ON r.org_id=cp.org_id AND r.person_id=cp.id AND r.active
       JOIN public.commissions c ON c.id=r.commission_id AND c.org_id=cp.org_id AND c.is_active
       WHERE cp.id=(item->>'person_id')::uuid AND cp.org_id=_org AND cp.display_name=item->>'name'
         AND (cp.user_id IS NULL OR EXISTS(SELECT FROM public.org_members om WHERE om.org_id=_org AND om.is_active AND om.user_id=cp.user_id)))
    THEN RAISE EXCEPTION 'AI_PERSON' USING ERRCODE='22023'; END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(payload->'commissions') LOOP
   IF NOT EXISTS(SELECT FROM public.commissions c WHERE c.id=(item->>'commission_id')::uuid
      AND c.org_id=_org AND c.is_active AND c.nome=item->>'commission_name' AND c.slug=item->>'commission_slug')
   THEN RAISE EXCEPTION 'AI_UNIT' USING ERRCODE='22023'; END IF;
 END LOOP;
 digest:=sha256(convert_to(payload::text,'UTF8'));
 IF p.request_id IS NOT NULL AND digest<>p.fingerprint THEN RAISE EXCEPTION 'AI_CHANGED' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ai-agenda:'||_org||':'||d,0));
 SELECT string_agg(e.id::text||'/'||e.lock_version,',' ORDER BY e.id) INTO conflicts
 FROM public.cronograma_eventos e WHERE e.org_id=_org AND e.status NOT IN ('cancelado','adiado')
 AND e.start_date+coalesce(e.start_time,time '00:00') < d+b
 AND coalesce(e.end_date,e.start_date)+coalesce(e.end_time,time '24:00')+
     CASE WHEN e.end_time<e.start_time AND coalesce(e.end_date,e.start_date)=e.start_date
      THEN interval '1 day' ELSE interval '0' END > d+a
 AND (e.created_by_user_id=u OR (payload->>'location_code' IS NOT NULL AND e.location_code=payload->>'location_code')
      OR lower(e.location)=lower(payload->>'location')
      OR e.id IN (SELECT r.event_id FROM public.cronograma_evento_responsaveis r WHERE r.org_id=_org
          AND (r.org_member_user_id=u OR r.person_id IN (SELECT (j->>'person_id')::uuid FROM jsonb_array_elements(payload->'responsibles') j))));
 IF payload->>'location_code'='centro_eventos_fenasoja' THEN
   IF public.get_user_org_role(u,_org) IN ('admin','gestor','operador') THEN
     SELECT EXISTS(SELECT FROM public.cronograma_restaurant_alert(_org,d,d,NULL)) INTO alert;
   ELSE
     alert:=NULL; -- No visibility of the Restaurant alert. Forwarding is still mandatory.
   END IF;
 END IF;
 warning:=sha256(convert_to(coalesce(conflicts,'')||':'||coalesce(alert::text,'restricted'),'UTF8'));
 IF p.request_id IS NOT NULL AND (p.warnings<>warning OR (p.created_at AT TIME ZONE 'America/Sao_Paulo')::date<>t::date)
 THEN UPDATE fenasoja_ai_private.proposals SET cancelled=true WHERE request_id=p.request_id;
      RETURN '{"state":"changed"}'; END IF;
 IF _mode='prepare' THEN
   IF p.request_id IS NULL THEN
     UPDATE fenasoja_ai_private.proposals SET cancelled=true WHERE actor=u AND org=_org AND session_id=sid
       AND NOT cancelled AND event_id IS NULL;
     INSERT INTO fenasoja_ai_private.proposals(actor,org,session_id,request_id,revision,fingerprint,warnings,expires_at)
       VALUES(u,_org,sid,_request,_revision,digest,warning,clock_timestamp()+interval '5 minutes') RETURNING * INTO p;
   END IF;
   RETURN jsonb_build_object('state','review','expires',p.expires_at,'conflict',conflicts IS NOT NULL,'restaurantAlert',alert);
 END IF;
 IF _mode<>'confirm' OR p.request_id IS NULL OR p.expires_at<=clock_timestamp() THEN RETURN '{"state":"expired"}'; END IF;
 -- Never accept an existing event id or expected_lock_version. The official transaction
 -- also checks request_id, membership, source identity, logs, forwarding and notifications.
 result:=public.cronograma_save_event(payload,NULL);
 eid:=(result->>'id')::uuid; v:=(result->>'lock_version')::bigint;
 IF eid IS NULL OR v IS DISTINCT FROM 1 OR result->>'org_id' IS DISTINCT FROM _org::text
    OR NOT EXISTS (SELECT FROM public.cronograma_eventos e WHERE e.id=eid AND e.org_id=_org
       AND e.source_key=payload->>'source_key' AND e.created_by_user_id=u AND e.lock_version=v)
    OR (SELECT count(*) FROM public.cronograma_evento_responsaveis r WHERE r.event_id=eid AND r.org_id=_org
        AND r.person_id IN (SELECT (v1->>'person_id')::uuid FROM jsonb_array_elements(payload->'responsibles') v1))
       <>jsonb_array_length(payload->'responsibles')
    OR (SELECT count(*) FROM public.cronograma_evento_comissoes l WHERE l.event_id=eid AND l.org_id=_org
        AND l.commission_id IN (SELECT (v2->>'commission_id')::uuid FROM jsonb_array_elements(payload->'commissions') v2))
       <>jsonb_array_length(payload->'commissions')
 THEN RAISE EXCEPTION 'AI_RECEIPT' USING ERRCODE='P0001'; END IF;
 UPDATE fenasoja_ai_private.proposals SET event_id=eid,saved_version=v,forwarded=(result->'restaurant_forwarding'->>'event_id') IS NOT NULL
 WHERE request_id=p.request_id RETURNING jsonb_build_object('state','created','id',event_id,'version',saved_version,'forwarded',forwarded) INTO receipt;
 RETURN receipt;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_event(uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_event(uuid,uuid,integer,text,jsonb) TO authenticated;

-- The directory is used only inside the resolver. The entire projected set is needed
-- to distinguish a unique name from a homonym on a different page.
CREATE FUNCTION public.fenasoja_ai_people(_org uuid,_origin uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE sc jsonb:=public.fenasoja_ai_scope(_org);
BEGIN
 IF sc IS NULL OR NOT coalesce((sc->>'write')::boolean AND (sc->>'agenda')::boolean
    OR (_origin IS NOT NULL AND public.cronograma_unit_can_manage(auth.uid(),_origin)
        AND EXISTS(SELECT FROM public.commissions WHERE org_id=_org AND id=_origin AND is_active)),false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(eligible) ORDER BY id),'[]') FROM (
    SELECT p.id,p.display_name AS name,p.user_id,m.nome_exibicao,m.is_active,m.is_core_team,
      array_agg(DISTINCT c.id ORDER BY c.id) AS units
    FROM public.commission_people p
    JOIN public.commission_responsibles r ON p.org_id=r.org_id AND p.id=r.person_id
    JOIN public.commissions c ON c.id=r.commission_id AND c.org_id=r.org_id
    LEFT JOIN public.org_members m ON m.org_id=p.org_id AND m.user_id=p.user_id AND m.is_active
    WHERE p.org_id=_org AND r.active AND r.responsible_type='pessoa' AND c.is_active
      AND NOT coalesce(c.is_legacy,false) AND nullif(trim(p.display_name),'') IS NOT NULL
      AND (p.user_id IS NULL OR m.user_id IS NOT NULL)
    GROUP BY p.id,p.display_name,p.user_id,m.nome_exibicao,m.is_active,m.is_core_team
 ) eligible);
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_people(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_people(uuid,uuid) TO authenticated;

CREATE FUNCTION public.fenasoja_ai_unit_agenda(_org uuid,_commission uuid,_from date,_until date,_period text,_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.is_org_member(auth.uid(),_org) OR NOT EXISTS
    (SELECT FROM public.commissions WHERE id=_commission AND org_id=_org AND is_active AND NOT coalesce(is_legacy,false))
    OR _from IS NULL OR _until IS NULL OR _until<=_from OR _until-_from>1096
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 WITH visible AS MATERIALIZED (
   SELECT e.* FROM public.cronograma_unit_agenda(_commission) e
   WHERE (_event IS NULL AND e.status NOT IN ('cancelado','cancelled','adiado','postponed')
     AND e.start_date+coalesce(e.start_time::time,time '00:00')<_until::timestamp
         - CASE WHEN _period='morning' THEN interval '12 hours' ELSE interval '0' END
     AND coalesce(e.end_date,e.start_date)+coalesce(e.end_time::time,time '24:00')
         + CASE WHEN e.end_time::time < e.start_time::time AND coalesce(e.end_date,e.start_date)=e.start_date
           THEN interval '1 day' ELSE interval '0' END > _from::timestamp
         + CASE WHEN _period='afternoon' THEN interval '12 hours' ELSE interval '0' END)
     OR (e.id=_event)
 ), page AS (SELECT * FROM visible ORDER BY start_date,start_time,id LIMIT 64)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM visible),'rows',coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'title',left(p.title,180),'date',p.start_date,'endDate',p.end_date,
    'start',left(p.start_time,5),'end',left(p.end_time,5),
    'timeLabel',left(p.event_time,60),'place',left(p.location,150),'status',p.status,
    'description',left(p.description,360),'subevents','[]'::jsonb,
    'people',coalesce((SELECT jsonb_agg(left(x->>'name',120)) FROM jsonb_array_elements(p.people) x
                       WHERE x->>'name' IS NOT NULL),'[]')
 ) ORDER BY p.start_date,p.start_time,p.id),'[]')) INTO result FROM page p;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_unit_agenda(uuid,uuid,date,date,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_unit_agenda(uuid,uuid,date,date,text,uuid) TO authenticated;
