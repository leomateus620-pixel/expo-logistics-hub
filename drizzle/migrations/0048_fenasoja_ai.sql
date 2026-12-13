DO $deploy$
DECLARE
  source constant text := $src$-- Only technical receipts and bounded counters. No audio, prompt, draft or business copy.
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
DECLARE u uuid:=auth.uid(); m public.org_members; project uuid; caps text[]; broad boolean; admin_area boolean;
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
 SELECT id INTO project FROM public.map_projects WHERE org_id=_org AND NOT is_archived ORDER BY updated_at DESC,id LIMIT 1;
 RETURN jsonb_build_object(
   'project',project,
   'segments',coalesce((SELECT jsonb_agg(s.slug ORDER BY s.slug) FROM public.map_segments s
     WHERE s.project_id=project AND s.is_active AND s.id IN (SELECT public.map_accessible_segment_ids())),'[]'),
   'name',m.nome_exibicao,'caps',caps,'full',broad,'admin',admin_area,
   'agenda',broad OR 'cronograma_eventos_access'=ANY(caps),
   'write',_org IN (SELECT public.cronograma_writer_org_ids()),
   'map',(broad OR caps && ARRAY['map.view','map.admin']) AND public.can_view_commercial_map(_org),
   'analytics',public.map_has_explicit_capability(_org,'map.analytics.view'),
   'sales',public.map_has_explicit_capability(_org,'map.manage_sales'),
   'finance',public.financial_can(_org,'financial_access'),
   'gastro',public.gastro_context(_org)->>'project_id' IS NOT NULL,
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
 IF _filter NOT IN ('mine','responsible','created','added','invited') OR _period NOT IN ('day','afternoon','morning')
    OR _from IS NULL OR _until IS NULL OR _until<=_from OR _until-_from>1096
 THEN RAISE EXCEPTION 'AI_RANGE' USING ERRCODE='22023'; END IF;
 WITH mine AS MATERIALIZED (
   SELECT r.event_id, r.created_at, NULL::text AS sub_title,
     (coalesce(r.is_primary,false) OR r.role IS NOT DISTINCT FROM 'Corresponsável') AS responsible FROM public.cronograma_evento_responsaveis r
     WHERE r.org_id=_org AND r.org_member_user_id=u AND r.responsible_type='member'
   UNION ALL
   SELECT s.parent_event_id,r.created_at,s.title,
     (coalesce(r.is_primary,false) OR r.role IS NOT DISTINCT FROM 'Corresponsável') FROM public.cronograma_subevento_responsaveis r
     JOIN public.cronograma_subeventos s ON s.id=r.subevent_id AND s.org_id=r.org_id
     WHERE r.org_id=_org AND r.org_member_user_id=u AND r.responsible_type='member'
       AND s.status NOT IN ('cancelado','cancelled')
 ), linked AS MATERIALIZED (
    SELECT event_id,bool_or(responsible) responsible,bool_or(NOT responsible) invited,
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
     AND CASE _filter WHEN 'responsible' THEN m.responsible WHEN 'invited' THEN m.invited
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
     FROM public.cronograma_evento_responsaveis r WHERE r.event_id=p.id AND r.org_id=_org
       AND (r.is_primary OR r.role='Corresponsável')),'[]')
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
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' SET lock_timeout='3s' AS $$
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
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR item - ARRAY['person_id','name','is_primary','role'] <> '{}'::jsonb
       OR item->'is_primary' IS DISTINCT FROM to_jsonb(item = payload->'responsibles'->0)
       OR item->>'role' IS DISTINCT FROM (CASE WHEN item <> payload->'responsibles'->0 THEN 'Corresponsável' END)
    THEN RAISE EXCEPTION 'AI_FIELDS' USING ERRCODE='22023'; END IF;
    IF NOT EXISTS(SELECT FROM public.commission_people cp
       JOIN public.commission_responsibles r ON r.org_id=cp.org_id AND r.person_id=cp.id AND r.active
       JOIN public.commissions c ON c.id=r.commission_id AND c.org_id=cp.org_id AND c.is_active
       WHERE cp.id=(item->>'person_id')::uuid AND cp.org_id=_org AND cp.display_name=item->>'name'
         AND (cp.user_id IS NULL OR EXISTS(SELECT FROM public.org_members om WHERE om.org_id=_org AND om.is_active AND om.user_id=cp.user_id)))
    THEN RAISE EXCEPTION 'AI_PERSON' USING ERRCODE='22023'; END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(payload->'commissions') LOOP
   IF jsonb_typeof(item) IS DISTINCT FROM 'object'
      OR item - ARRAY['commission_id','commission_name','commission_slug','relation_role'] <> '{}'::jsonb
      OR item->>'relation_role' IS DISTINCT FROM (CASE WHEN item=payload->'commissions'->0 THEN 'principal' ELSE 'participante' END)
   THEN RAISE EXCEPTION 'AI_FIELDS' USING ERRCODE='22023'; END IF;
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
 IF _mode<>'confirm' OR p.request_id IS NULL OR p.expires_at<=clock_timestamp()
    OR (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date<>t::date
 THEN RETURN '{"state":"expired"}'; END IF;
 -- Never accept an existing event id or expected_lock_version. The official transaction
 -- also checks request_id, membership, source identity, logs, forwarding and notifications.
 result:=public.cronograma_save_event(payload,NULL);
 eid:=(result->>'id')::uuid; v:=(result->>'lock_version')::bigint;
 IF eid IS NULL OR v IS DISTINCT FROM 1 OR result->>'org_id' IS DISTINCT FROM _org::text
    OR NOT EXISTS (SELECT FROM public.cronograma_eventos e WHERE e.id=eid AND e.org_id=_org
       AND e.source_key=payload->>'source_key' AND e.created_by_user_id=u AND e.lock_version=v)
    OR (SELECT count(*) FROM public.cronograma_evento_responsaveis r WHERE r.event_id=eid AND r.org_id=_org
        AND EXISTS(SELECT FROM jsonb_array_elements(payload->'responsibles') v1
          WHERE r.person_id=(v1->>'person_id')::uuid AND r.role IS NOT DISTINCT FROM v1->>'role'
            AND r.is_primary=(v1->>'is_primary')::boolean))
       <>jsonb_array_length(payload->'responsibles')
    OR (SELECT count(*) FROM public.cronograma_evento_comissoes l WHERE l.event_id=eid AND l.org_id=_org
        AND l.commission_id IN (SELECT (v2->>'commission_id')::uuid FROM jsonb_array_elements(payload->'commissions') v2))
       <>jsonb_array_length(payload->'commissions')
 THEN RAISE EXCEPTION 'AI_RECEIPT' USING ERRCODE='P0001'; END IF;
 -- A wait inside the official save can outlive the grant or the confirmation.
 -- Raising here rolls back the event, dependencies, notification queue and request log together.
 IF public.fenasoja_ai_scope(_org) IS DISTINCT FROM scope
    OR (origin IS NOT NULL AND public.cronograma_unit_can_manage(u,origin) IS NOT TRUE)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 IF p.expires_at<=clock_timestamp() OR (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date<>t::date
    OR d+a<=clock_timestamp() AT TIME ZONE 'America/Sao_Paulo'
 THEN RAISE EXCEPTION 'AI_EXPIRED' USING ERRCODE='22023'; END IF;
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

CREATE FUNCTION fenasoja_ai_private.unit_ok(_org uuid,_commission uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH sc AS MATERIALIZED(SELECT public.fenasoja_ai_scope(_org) AS scope),
 units AS (SELECT scope,u->>'slug' AS slug,(u->>'member')::boolean AS member
   FROM sc CROSS JOIN LATERAL jsonb_array_elements(scope->'units') u WHERE u->>'id'=_commission::text),
 allowed AS (SELECT *,CASE slug
-- BEGIN GENERATED COMMISSION CAPABILITIES
   WHEN 'acolhimento-e-bem-comum' THEN 'acolhimento_e_bem_comum_access'
   WHEN 'agricultura-soja-e-derivados' THEN 'agricultura_soja_e_derivados_access'
   WHEN 'arte-e-cultura' THEN 'arte_cultura_access'
   WHEN 'bilheteria' THEN 'bilheteria_access'
   WHEN 'credenciamento' THEN 'credenciamento_access'
   WHEN 'cooperativismo' THEN 'cooperativismo_access'
   WHEN 'espaco-do-automovel' THEN 'espaco_do_automovel_access'
   WHEN 'exporural' THEN 'exporural_access'
   WHEN 'gastronomia' THEN 'gastronomia_access'
   WHEN 'industria-comercio-e-servicos' THEN 'industria_comercio_servicos_access'
   WHEN 'infraestrutura-e-seguranca-do-trabalho' THEN 'infraestrutura_access'
   WHEN 'inovacao-e-experiencia' THEN 'inovacao_e_experiencia_access'
   WHEN 'logistica-hotelaria-e-turismo' THEN 'logistica_access'
   WHEN 'mercosul' THEN 'mercosul_access'
   WHEN 'novas-geracoes' THEN 'novas_geracoes_access'
   WHEN 'pecuaria' THEN 'pecuaria_access'
   WHEN 'prevencao-e-combate-a-incendio' THEN 'prevencao_e_combate_a_incendio_access'
   WHEN 'recepcao-e-cerimonial' THEN 'recepcao_e_cerimonial_access'
   WHEN 'relacionamento-e-experiencia' THEN 'relacionamento_e_experiencia_access'
   WHEN 'relacoes-estrategicas' THEN 'relacoes_estrategicas_access'
   WHEN 'saude-bem-estar-e-acessibilidade' THEN 'saude_bem_estar_e_acessibilidade_access'
   WHEN 'seguranca' THEN 'seguranca_access'
   WHEN 'servicos' THEN 'servicos_access'
   WHEN 'shows' THEN 'shows_access'
   WHEN 'soja-store' THEN 'soja_store_access'
   WHEN 'soy-summit' THEN 'soy_summit_access'
   WHEN 'assessoria-de-sustentabilidade' THEN 'assessoria_de_sustentabilidade_access'
   WHEN 'assessoria-de-imprensa' THEN 'assessoria_de_imprensa_access'
   WHEN 'assessoria-juridica' THEN 'assessoria_juridica_access'
   WHEN 'assessoria-de-relacoes-internacionais' THEN 'assessoria_de_relacoes_internacionais_access'
   WHEN 'assessoria-de-protocolo' THEN 'assessoria_de_protocolo_access'
   WHEN 'assessoria-de-marketing' THEN 'assessoria_de_marketing_access'
   WHEN 'assessoria-de-sistemas' THEN 'assessoria_de_sistemas_access'
-- END GENERATED COMMISSION CAPABILITIES
 END AS capability FROM units)
 SELECT EXISTS(SELECT FROM allowed WHERE capability IS NOT NULL AND
   CASE WHEN slug='gastronomia' THEN (scope->>'gastro')::boolean
   ELSE member OR (scope->>'admin')::boolean OR (scope->'caps') ? capability
     OR (slug='logistica-hotelaria-e-turismo' AND (scope->>'full')::boolean) END);
$$;
REVOKE ALL ON FUNCTION fenasoja_ai_private.unit_ok(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION fenasoja_ai_private.unit_ok(uuid,uuid) TO authenticated;

CREATE FUNCTION public.fenasoja_ai_unit_agenda(_org uuid,_commission uuid,_from date,_until date,_period text,_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT fenasoja_ai_private.unit_ok(_org,_commission) OR NOT EXISTS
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
                       WHERE x->>'name' IS NOT NULL AND (x->>'is_primary'='true' OR x->>'role'='Corresponsável')),'[]')
 ) ORDER BY p.start_date,p.start_time,p.id),'[]')) INTO result FROM page p;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_unit_agenda(uuid,uuid,date,date,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_unit_agenda(uuid,uuid,date,date,text,uuid) TO authenticated;

-- Availability is advisory and uses exactly the same occupancy function as the venue
-- form. Never return the function's titles, conflict ids, contacts or evidence tokens.
CREATE FUNCTION public.fenasoja_ai_venue(_org uuid,_space text,_day date,_start time,_end time,_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE space public.venue_spaces; t1 timestamptz; t2 timestamptz; spans jsonb; row_start timestamptz; row_end timestamptz;
BEGIN
 IF NOT coalesce((public.venue_get_permissions(_org)->>'venue_events_access')::boolean,false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 IF _space NOT IN ('restaurante','arena') OR _kind NOT IN ('availability','next','setup')
    OR _kind IS NULL OR _space IS NULL OR _day IS NULL
 THEN RAISE EXCEPTION 'AI_FIELDS' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT space FROM public.venue_spaces s
  WHERE s.org_id=_org AND s.slug=_space||'-fenasoja' AND s.active;
 IF _kind='next' THEN
   SELECT es.start_at,es.end_at INTO row_start,row_end FROM public.venue_event_spaces es
    JOIN public.venue_events e ON es.event_id=e.id AND e.org_id=es.org_id
    WHERE es.space_id=space.id AND es.org_id=_org AND e.status='confirmado' AND es.blocks_availability
      AND es.start_at>=greatest(now(),_day::timestamp AT TIME ZONE 'America/Sao_Paulo')
    ORDER BY es.start_at,es.id LIMIT 1;
 ELSIF _kind='setup' THEN
   SELECT es.setup_start_at,es.start_at INTO row_start,row_end FROM public.venue_event_spaces es
     JOIN public.venue_events e ON es.event_id=e.id AND e.org_id=es.org_id
    WHERE es.space_id=space.id AND es.org_id=_org AND es.blocks_availability
      AND e.status NOT IN ('cancelado','recusado','rascunho') AND es.setup_start_at<es.start_at
      AND es.setup_start_at<(_day+coalesce(_end,time '24:00')) AT TIME ZONE 'America/Sao_Paulo'
      AND es.start_at>(_day+coalesce(_start,time '00:00')) AT TIME ZONE 'America/Sao_Paulo'
    ORDER BY es.setup_start_at,es.id LIMIT 1;
 ELSE
   IF _start IS NULL OR _end IS NULL OR _start>=_end
     OR NOT EXISTS(SELECT FROM public.venue_space_booking_units bu WHERE bu.org_id=_org AND bu.space_id=space.id)
   THEN RAISE EXCEPTION 'AI_NO_UNIT' USING ERRCODE='P0002'; END IF;
   t1:=(_day+_start) AT TIME ZONE 'America/Sao_Paulo';
   t2:=(_day+_end) AT TIME ZONE 'America/Sao_Paulo';
   WITH candidates AS (
      SELECT minutes, t1+make_interval(mins=>minutes) a,t2+make_interval(mins=>minutes) b
      FROM unnest(ARRAY[0,-180,-120,-60,-30,30,60,120,180]) AS minutes
   ), slots AS (
      SELECT a,b,minutes,NOT EXISTS(SELECT FROM public.venue_check_availability(_org,ARRAY[space.id],
        a-make_interval(mins=>space.required_setup_minutes),b+make_interval(mins=>space.required_teardown_minutes),
        NULL,NULL,a,b,NULL)) AS free,
        EXISTS(SELECT FROM public.venue_event_spaces es JOIN public.venue_events e ON e.id=es.event_id AND es.org_id=e.org_id
         WHERE es.org_id=_org AND e.approval_status IN ('pendente','em_analise')
           AND e.status NOT IN ('cancelado','recusado','rascunho') AND NOT es.blocks_availability
           AND es.setup_start_at<b+make_interval(mins=>space.required_teardown_minutes)
           AND es.teardown_end_at>a-make_interval(mins=>space.required_setup_minutes)
           AND es.space_id IN (SELECT m.space_id FROM public.venue_space_booking_units m
             JOIN public.venue_space_booking_units s ON m.org_id=s.org_id AND m.booking_unit_id=s.booking_unit_id
             WHERE s.org_id=_org AND s.space_id=space.id)) AS pending
      FROM candidates WHERE (a AT TIME ZONE 'America/Sao_Paulo')::date=_day
        AND (b AT TIME ZONE 'America/Sao_Paulo')::date=_day AND (minutes=0 OR a>=now())
   )
   SELECT jsonb_agg(jsonb_build_object('from',to_char(a AT TIME ZONE 'America/Sao_Paulo','HH24:MI'),
           'to',to_char(b AT TIME ZONE 'America/Sao_Paulo','HH24:MI'),'free',free,'pending',pending)
           ORDER BY abs(minutes),minutes) INTO spans FROM slots;
   RETURN jsonb_build_object('intervals',spans,'setup',space.required_setup_minutes,'teardown',space.required_teardown_minutes);
 END IF;
 IF row_start IS NULL OR row_end IS NULL THEN RETURN '{"intervals":[]}'; END IF;
 RETURN jsonb_build_object('date',(row_start AT TIME ZONE 'America/Sao_Paulo')::date,
    'endDate',(row_end AT TIME ZONE 'America/Sao_Paulo')::date,
    'intervals',jsonb_build_array(jsonb_build_object('from',to_char(row_start AT TIME ZONE 'America/Sao_Paulo','HH24:MI'),
      'to',to_char(row_end AT TIME ZONE 'America/Sao_Paulo','HH24:MI'),'free',false)));
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_venue(uuid,text,date,time,time,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_venue(uuid,text,date,time,time,text) TO authenticated;

-- financial_can owns the roster check, including for the organization's administrators.
CREATE FUNCTION public.fenasoja_ai_finance(_org uuid,_year integer,_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE e record; summary jsonb; cash bigint;
BEGIN
 IF NOT coalesce(public.financial_can(_org,'financial_access'),false) OR NOT public.is_org_member(auth.uid(),_org)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 SELECT id,label,code,status,period_start,period_end INTO STRICT e FROM public.financial_editions
 WHERE org_id=_org AND code=_year;
 IF _day IS NOT NULL THEN
   IF _day NOT BETWEEN e.period_start AND e.period_end THEN RETURN NULL; END IF;
   SELECT coalesce(sum(amount_cents),0) INTO cash FROM public.financial_movements
      WHERE org_id=_org AND edition_id=e.id AND occurred_on=_day AND direction='entrada';
   summary:=jsonb_build_object('cash',cash);
 ELSE
   summary:=public.financial_edition_summary(_org,e.id);
   IF (summary->'edition'->>'id')::uuid IS DISTINCT FROM e.id THEN RETURN NULL; END IF;
   summary:=jsonb_build_object('planned',summary#>'{expenses,planned_cents}',
     'committed',summary#>'{expenses,committed_cents}','paid',summary#>'{expenses,paid_cents}',
     'projected',summary#>'{revenues,projected_cents}','confirmed',summary#>'{revenues,confirmed_cents}',
     'received',summary#>'{revenues,received_cents}','inflow',summary#>'{movements,inflow_cents}',
     'outflow',summary#>'{movements,outflow_cents}');
 END IF;
 RETURN jsonb_build_object('year',e.code,'start',e.period_start,'end',e.period_end,'values',summary);
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_finance(uuid,integer,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_finance(uuid,integer,date) TO authenticated;

CREATE FUNCTION public.fenasoja_ai_operations(_org uuid,_commission uuid,_kind text,_year int,_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE slug_ text; data jsonb; lower_bound timestamptz:=_day::timestamp AT TIME ZONE 'America/Sao_Paulo';
 upper_bound timestamptz:=(_day+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
BEGIN
 IF NOT fenasoja_ai_private.unit_ok(_org,_commission) OR _year IS NULL OR _year NOT IN (2026,2028)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 SELECT slug INTO STRICT slug_ FROM public.commissions WHERE org_id=_org AND id=_commission AND is_active;
 IF _kind='team' THEN
   WITH people AS (SELECT DISTINCT p.id,p.display_name FROM public.commission_responsibles r
     JOIN public.commission_people p ON r.person_id=p.id AND p.org_id=r.org_id
     WHERE r.org_id=_org AND r.commission_id=_commission AND r.active AND r.responsible_type='pessoa'
     AND (p.user_id IS NULL OR EXISTS(SELECT FROM public.org_members m WHERE m.user_id=p.user_id AND m.org_id=p.org_id AND m.is_active)))
   SELECT jsonb_build_object('total',count(*),'items','[]'::jsonb,
     'names',coalesce((SELECT jsonb_agg(display_name ORDER BY display_name) FROM
      (SELECT left(display_name,125) display_name FROM people ORDER BY display_name,id LIMIT 12) q),'[]')) INTO data FROM people;
 ELSIF _kind='pending' AND slug_<>'logistica-hotelaria-e-turismo' THEN
   SELECT jsonb_build_object('total',count(*),'items','[]'::jsonb) INTO data
     FROM public.cronograma_unit_agenda(_commission) e
     WHERE e.status IN ('aguardando_definicao','pendente') OR
       (e.status NOT IN ('concluido','concluído','completed','cancelado','cancelled') AND e.start_date IS NULL);
 ELSIF slug_='logistica-hotelaria-e-turismo' AND _kind IN ('fleet','carts') AND _day IS NULL THEN
   -- Situação cadastrada. Não é promessa de disponibilidade nem consulta de reservas.
   WITH list AS (
     SELECT v.status::text state FROM public.vehicles v
       WHERE _kind='fleet' AND v.org_id=_org AND v.cycle_year=_year
     UNION ALL
     SELECT v.status::text FROM public.electric_carts v
       WHERE _kind='carts' AND v.org_id=_org AND v.cycle_year=_year
   ), grouped AS (SELECT state,count(*) n FROM list GROUP BY state)
   SELECT jsonb_build_object('total',coalesce(sum(n),0),'items',coalesce(jsonb_agg(jsonb_build_object(
       'time',NULL,'state',state,'count',n) ORDER BY state),'[]')) INTO data FROM grouped;
 ELSIF slug_='logistica-hotelaria-e-turismo' AND _kind IN ('journeys','pending','guests','tasks','itinerary') THEN
   WITH list AS MATERIALIZED (
     SELECT t.id,t.inicio_em AS at_time,t.status::text AS state FROM public.transports t
     WHERE _kind IN ('journeys','pending') AND t.org_id=_org AND t.cycle_year=_year
       AND t.status NOT IN ('cancelado','concluido') AND (_kind<>'pending' OR t.status='pendente')
       AND (CASE WHEN _day IS NOT NULL THEN t.inicio_em>=lower_bound AND t.inicio_em<upper_bound
          ELSE _kind='pending' OR coalesce(t.fim_em,t.inicio_em)>=now() END)
     UNION ALL
     SELECT g.id,g.checkin_em,'check-in' FROM public.guests_safe g
     WHERE _kind='guests' AND g.org_id=_org AND g.cycle_year=_year AND
       (CASE WHEN _day IS NOT NULL THEN g.checkin_em>=lower_bound AND g.checkin_em<upper_bound ELSE g.checkin_em>=now() END)
     UNION ALL
     SELECT t.id,t.due_em,'pendente' FROM public.tasks t
     WHERE _kind='tasks' AND t.org_id=_org AND t.cycle_year=_year AND t.status='pendente'
       AND (_day IS NULL OR (t.due_em>=lower_bound AND t.due_em<upper_bound))
     UNION ALL
     SELECT e.id,e.inicio_em,'compromisso operacional' FROM public.events e
     WHERE _kind='itinerary' AND e.org_id=_org AND e.cycle_year=_year AND
       (CASE WHEN _day IS NOT NULL THEN e.inicio_em<upper_bound AND coalesce(e.fim_em,e.inicio_em)>=lower_bound
         ELSE coalesce(e.fim_em,e.inicio_em)>=now() END)
   ), next_rows AS (SELECT * FROM list ORDER BY at_time NULLS LAST,id LIMIT 8)
   SELECT jsonb_build_object('total',(SELECT count(*) FROM list),'items',coalesce(jsonb_agg(jsonb_build_object(
      'time',to_char(at_time AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY HH24:MI'),'state',state) ORDER BY at_time,id),'[]')) INTO data FROM next_rows;
 ELSE RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 RETURN data;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_operations(uuid,uuid,text,integer,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_operations(uuid,uuid,text,integer,date) TO authenticated;

-- Keep supplier details and financial fields out of dashboard/stock answers.
CREATE FUNCTION public.fenasoja_ai_store(_org uuid,_commission uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE access_ jsonb; data jsonb;
BEGIN
 IF NOT fenasoja_ai_private.unit_ok(_org,_commission) OR NOT EXISTS(SELECT FROM public.commissions
    WHERE id=_commission AND org_id=_org AND slug='soja-store' AND is_active)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 access_:=public.soja_store_access(_org,_commission);
 IF NOT coalesce((access_->>'enabled')::boolean AND (access_->'capabilities') ? 'stock.view',false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 data:=public.soja_store_stock(_org,_commission,NULL,NULL,12,0);
 RETURN jsonb_build_object('total',data->'total','items',
   coalesce((SELECT jsonb_agg(jsonb_build_object('product',left(i->>'product_name',85),
     'variant',left(i->>'variant_label',48),'place',left(i->>'location_name',55),
     'available',i->>'available_quantity','unit',left(i->>'unit',20)) ORDER BY n)
     FROM jsonb_array_elements(data->'items') WITH ORDINALITY t(i,n)),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_store(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_store(uuid,uuid) TO authenticated;

CREATE FUNCTION public.fenasoja_ai_gastro(_org uuid,_commission uuid,_kind text,_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE project uuid; data jsonb;
BEGIN
 IF NOT fenasoja_ai_private.unit_ok(_org,_commission) OR _day IS NULL OR NOT EXISTS(SELECT FROM public.commissions
    WHERE id=_commission AND org_id=_org AND slug='gastronomia' AND is_active)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 project:=(public.gastro_context(_org)->>'project_id')::uuid;
 IF project IS NULL OR project NOT IN (SELECT public.gastro_accessible_projects())
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 IF _kind IN ('points','suppliers') THEN
   data:=public.gastro_catalog(project,_day,0,13)->_kind;
   RETURN (SELECT jsonb_build_object('more',jsonb_array_length(data)>12,'items',coalesce(jsonb_agg(
     CASE WHEN _kind='points' THEN jsonb_build_object('label',left(x->>'name',120),'value',left(x->>'structure_name',140))
       ELSE jsonb_build_object('label',left(coalesce(nullif(x->>'trade_name',''),x->>'name'),130),'value',left(coalesce(nullif(x->>'supply_type',''),'Fornecedor'),120)) END ORDER BY n),'[]'))
    FROM jsonb_array_elements(data) WITH ORDINALITY v(x,n) WHERE n<=12);
 ELSIF _kind='drinks' THEN
   data:=public.gastro_beverage_rollup(project,_day,_day,0,13,now())->'rows';
   RETURN (SELECT jsonb_build_object('more',jsonb_array_length(data)>12,'items',coalesce(jsonb_agg(jsonb_build_object(
     'label',left(x->>'product',85)||' · '||left(x->>'destination',80),
     'value',(x->>'out_packs')||' saídas · '||(x->>'returned_packs')||' devoluções') ORDER BY n),'[]'))
     FROM jsonb_array_elements(data) WITH ORDINALITY v(x,n) WHERE n<=12);
 ELSIF _kind IN ('energy','consumption','costs') THEN
   -- The official position function resolves reversals and billing coverage before projection.
   WITH filtered AS (SELECT point_total x FROM public.gastro_fin_positions(project,_day,_day,NULL,NULL)
     ORDER BY point_total->>'point_name',point_total->>'lot_id',point_total->>'operator_id' LIMIT 13)
   SELECT jsonb_build_object('more',(SELECT count(*)>12 FROM filtered),'items',coalesce(jsonb_agg(jsonb_build_object(
     'label',left(x->>'point_name',135),'cents',(x->>(CASE _kind WHEN 'consumption' THEN 'credit' WHEN 'energy' THEN 'charged' ELSE 'approved_balance' END))::bigint,
     'ready',_kind='consumption' OR (x->>'energy_ready')::boolean) ORDER BY x->>'point_name'),'[]')) INTO data
     FROM (SELECT x FROM filtered LIMIT 12) q;
   RETURN data;
 END IF;
 RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_gastro(uuid,uuid,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_gastro(uuid,uuid,text,date) TO authenticated;

-- A snapshot is built by one statement before any client pagination. The Edge
-- handler then runs the exact dashboard selectors over the projected rows.
CREATE FUNCTION public.fenasoja_ai_map(_org uuid,_segment text,_mode text,_lot uuid,_filters jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE sc jsonb:=public.fenasoja_ai_scope(_org); project uuid:=(sc->>'project')::uuid; seg uuid;
 result jsonb; internal boolean:=(sc->>'map')::boolean; detailed boolean;
BEGIN
 IF sc IS NULL OR project IS NULL OR _mode IS NULL OR _mode NOT IN ('map','find','available','inventory','value','price')
    OR _mode='price' AND _lot IS NULL OR _mode IN ('inventory','value') AND NOT
      coalesce(internal AND (sc->>'analytics')::boolean AND (_mode<>'value' OR (sc->>'sales')::boolean),false)
    OR NOT coalesce(internal OR (_segment IS NOT NULL AND (sc->'segments') ? _segment),false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 IF _segment IS NOT NULL THEN
   SELECT id INTO STRICT seg FROM public.map_segments WHERE project_id=project AND slug=_segment AND is_active;
   IF NOT internal AND NOT public.map_can_access_segment(seg) THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 IF _mode='map' THEN RETURN jsonb_build_object('project',project,'rows','[]'::jsonb); END IF;
 IF _filters IS NULL OR jsonb_typeof(_filters)<>'object' OR _filters-ARRAY['number','hall','block','name']<>'{}'
    OR length(_filters::text)>500 OR _mode='find' AND _lot IS NULL AND _filters='{}'
 THEN RAISE EXCEPTION 'AI_FIELDS' USING ERRCODE='22023'; END IF;
 detailed:=_mode IN ('price','value');
 WITH RECURSIVE parents AS (
   SELECT p.id AS node,p.id AS root,p.public_identifier AS hall,ARRAY[p.id] AS path
     FROM public.map_entities p WHERE p.project_id=project AND p.classification='PAVILION' AND NOT p.is_archived
   UNION ALL
   SELECT child.id,p.root,p.hall,p.path||child.id FROM parents p
     JOIN public.map_entities child ON child.parent_entity_id=p.node AND child.project_id=project AND NOT child.is_archived
   WHERE child.id<>ALL(p.path) AND cardinality(p.path)<32
 ), halls AS (
   SELECT DISTINCT ON (node) node,hall FROM parents ORDER BY node,cardinality(path),root
 ), base AS MATERIALIZED (
   SELECT l.id,l.entity_id,l.block,l.lot_number,l.display_name,l.official_area_sqm,l.commercial_package_role,
     l.commercial_package_principal_lot_id,l.commercial_unit,l.cession_id,
     CASE WHEN l.cession_id IS NOT NULL THEN 'CEDED' ELSE l.status::text END AS status,
     h.hall,sg.slug AS segment,CASE WHEN l.commercial_unit IN ('FOOD_POINT','FIXED_PACKAGE') THEN owner.name END AS structure
   FROM public.commercial_lots l JOIN public.map_entities e ON e.project_id=l.project_id AND e.id=l.entity_id
     LEFT JOIN public.map_segments sg ON sg.id=e.segment_id AND sg.project_id=project AND sg.is_active
     LEFT JOIN halls h ON h.node=e.id
     LEFT JOIN public.map_entities owner ON owner.project_id=project AND NOT owner.is_archived AND owner.id=
       CASE WHEN l.commercial_unit='FIXED_PACKAGE' THEN
        CASE WHEN e.metadata->>'commercialPackageAnchorEntityId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN (e.metadata->>'commercialPackageAnchorEntityId')::uuid END ELSE e.parent_entity_id END
   WHERE l.project_id=project AND l.archived_at IS NULL AND NOT e.is_archived
    AND (seg IS NULL OR e.segment_id=seg)
 ), eligible AS MATERIALIZED (
   SELECT b.* FROM base b WHERE
    (b.commercial_package_role IS DISTINCT FROM 'COMPONENT' OR b.status IN ('SALE_OPEN','SOLD'))
    AND b.id NOT IN (SELECT s.commercial_package_principal_lot_id FROM base s WHERE s.commercial_package_role='COMPONENT'
       AND s.status IN ('SALE_OPEN','SOLD') AND s.commercial_package_principal_lot_id IS NOT NULL)
    AND (_mode<>'available' OR b.status='AVAILABLE')
    AND (_lot IS NULL OR b.id=_lot)
    AND (NOT _filters?'hall' OR b.hall=_filters->>'hall')
    AND (NOT _filters?'block' OR upper(trim(b.block))=upper(_filters->>'block'))
    AND (NOT _filters?'number' OR ltrim(upper(trim(b.lot_number)),'0')=ltrim(upper(_filters->>'number'),'0'))
    AND (NOT _filters?'name' OR position(public.kb_normalize(_filters->>'name') in public.kb_normalize(b.display_name))>0)
    ORDER BY b.block,b.lot_number,b.id LIMIT CASE WHEN _mode IN ('inventory','value') THEN NULL ELSE 65 END
 ), price AS MATERIALIZED (
   SELECT p.lot_id,min(p.renovacao_total) AS renewal,min(p.segunda_total) AS second
   FROM public.commercial_lot_pricing_2028 p JOIN eligible e ON e.id=p.lot_id AND e.entity_id=p.entity_id
   WHERE detailed AND p.project_id=project AND p.resolution_status<>'EXCLUIDO' AND e.status NOT IN ('UNAVAILABLE','CEDED')
   GROUP BY p.lot_id HAVING count(*)=1
 ), sales AS MATERIALIZED (
   SELECT s.lot_id,min(coalesce(s.pix_net_amount,s.negotiated_value)) amount
   FROM public.lot_sales s JOIN eligible e ON e.id=s.lot_id
   WHERE _mode='value' AND ((e.status='SOLD' AND s.status='CONFIRMED') OR (e.status='SALE_OPEN' AND s.status='OPEN'))
   GROUP BY s.lot_id HAVING count(*)=1
 )
 SELECT jsonb_build_object('project',project,'rows',coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'entity',e.entity_id,'number',e.lot_number,'block',e.block,'hall',e.hall,
    'label',left(e.display_name,150),'segment',e.segment,'unit',coalesce(e.commercial_unit,'SQUARE_METER'),
    'status',e.status,'structure',left(e.structure,140),'area',e.official_area_sqm)
    || CASE WHEN detailed THEN jsonb_build_object('renewal',p.renewal,'second',p.second,'sale',s.amount)
      ELSE '{}'::jsonb END ORDER BY e.block,e.lot_number,e.id),'[]')) INTO result
 FROM eligible e LEFT JOIN price p ON p.lot_id=e.id LEFT JOIN sales s ON s.lot_id=e.id;
 IF _mode='price' AND result#>>'{rows,0,status}'='CEDED'
   AND (public.map_has_explicit_capability(_org,'map.manage_sales') OR public.map_has_explicit_capability(_org,'map.manage_contracts'))
 THEN
   SELECT jsonb_set(result,'{rows,0}',(result#>'{rows,0}')||jsonb_build_object(
       'renewal',l.cession_original_pricing->'renewal','second',l.cession_original_pricing->'second')) INTO result
   FROM public.commercial_lots l WHERE l.project_id=project AND l.id=_lot AND l.cession_id IS NOT NULL;
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_map(uuid,text,text,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_map(uuid,text,text,uuid,jsonb) TO authenticated;

-- Use the same generation across all pages of the official analytics RPCs.
-- The original signature cycle (not max(item.signed_at)) is authoritative.
CREATE FUNCTION public.fenasoja_ai_commercial(_org uuid,_day date,_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE sc jsonb:=public.fenasoja_ai_scope(_org); project uuid:=(sc->>'project')::uuid;
 source jsonb; generation_ text; n int; registered int; completed int; unknown_ int; read_ int;
 period date; page_ jsonb; offset_ int; paid bigint:=0; row_ jsonb; count_ int:=0;
BEGIN
 IF project IS NULL OR _day IS NULL OR _kind IS NULL OR _kind NOT IN ('orders','installments')
    OR NOT coalesce((sc->>'map')::boolean AND (sc->>'sales')::boolean AND (sc->>'analytics')::boolean,false)
 THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
 source:=public.commercial_sales_analytics_summary(project,_day);
 generation_:=source->>'generation';
 IF generation_ IS NULL OR (source->>'projectId')::uuid IS DISTINCT FROM project THEN RETURN NULL; END IF;
 IF _kind='orders' THEN
   SELECT count(DISTINCT o.id) INTO registered FROM public.lot_sale_orders o
     WHERE o.project_id=project AND o.status='CONFIRMED' AND o.reverted_at IS NULL AND
       o.created_at>=_day::timestamp AT TIME ZONE 'America/Sao_Paulo' AND
       o.created_at<(_day+1)::timestamp AT TIME ZONE 'America/Sao_Paulo'
       AND o.id IN(SELECT i.order_id FROM public.lot_sale_order_items i WHERE i.contract_state<>'CANCELLED');
   n:=(source#>>'{signature,count}')::int;
   IF n IS NULL OR n>1000000 THEN RETURN NULL; END IF;
   SELECT coalesce(sum(value::int),0) INTO unknown_ FROM jsonb_each_text(source#>'{signature,exclusions}')
    WHERE key IN ('UNPROVEN_COMPLETION','LEGACY_UNVERIFIED','INVALID_TIMESTAMP','CANCELLED_OR_INCONSISTENT');
   WITH pages AS MATERIALIZED (
     SELECT public.commercial_sales_signature_details(project,generation_,100,k) AS detail
       FROM generate_series(0,n-1,100) k
   ), valid AS (
     SELECT x->>'order_id' id,(x->>'completed_at')::timestamptz finished FROM pages
       CROSS JOIN LATERAL jsonb_array_elements(detail->'rows') x
       WHERE detail->>'generation'=generation_ AND (detail->>'total')::int=n
   )
   SELECT count(DISTINCT id),count(DISTINCT id) FILTER(WHERE (finished AT TIME ZONE 'America/Sao_Paulo')::date=_day)
     INTO read_,completed FROM valid;
   IF read_<>n THEN RETURN NULL; END IF;
   RETURN jsonb_build_object('registered',registered,'completed',completed,'unknown',unknown_);
 END IF;
 -- Charge is the settled amount including covered fees, net of discounts. Occurrence
 -- uses paidAt, independently of the due-month grouping used by the dashboard.
 FOR period IN SELECT DISTINCT date_trunc('month',i.due_date)::date FROM public.lot_sale_installments i
    JOIN public.lot_sale_orders o ON i.order_id=o.id
    WHERE o.project_id=project AND o.status='CONFIRMED' AND i.payment_status='PAID'
      AND (i.paid_at AT TIME ZONE 'America/Sao_Paulo')::date=_day
 LOOP
   offset_:=0;
   LOOP
     page_:=public.commercial_sales_cashflow_month(project,period,generation_,100,offset_);
     n:=(page_->>'total')::int;
     IF page_->>'generation' IS DISTINCT FROM generation_ OR n IS NULL OR n>1000000
       OR jsonb_array_length(page_->'rows') IS DISTINCT FROM least(100,n-offset_) THEN RETURN NULL; END IF;
     FOR row_ IN SELECT value FROM jsonb_array_elements(page_->'rows') LOOP
       IF row_->>'status'='PAID' AND ((row_->>'paidAt')::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date=_day THEN
         paid:=paid+(row_->>'chargeCents')::bigint;
         count_:=count_+1;
       END IF;
     END LOOP;
     offset_:=offset_+100;
     EXIT WHEN offset_>=n;
   END LOOP;
 END LOOP;
 RETURN jsonb_build_object('paid',paid,'installments',count_,'incomplete',
   (source#>>'{reconciliation,undistributedOrders}')::int>0 OR (source#>>'{reconciliation,paidWithoutDate}')::int>0
   OR (source#>>'{reconciliation,unknownSaleValues}')::int>0);
END $$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_commercial(uuid,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_commercial(uuid,date,text) TO authenticated;
$src$;
  expected constant text := 'd0174748bb937ad03360fb6b2d99a857683e153148835657b8863748bd896479';
  previous text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-ai-20261213063000',0));
  IF encode(sha256(convert_to(source,'UTF8')),'hex') <> expected THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH';
  END IF;
  SELECT encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex') INTO previous
    FROM supabase_migrations.schema_migrations WHERE version='20261213063000';
  IF FOUND THEN
    IF previous IS DISTINCT FROM expected OR to_regprocedure('public.fenasoja_ai_scope(uuid)') IS NULL THEN
      RAISE EXCEPTION 'FENASOJA_AI_MIGRATION_CONFLICT';
    END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
  VALUES ('20261213063000','fenasoja_ai',ARRAY[source]);
END $deploy$;
