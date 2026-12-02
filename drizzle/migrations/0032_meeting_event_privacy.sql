DO $deploy$
DECLARE
  source constant text := $migration_20261202190000$-- Meet audiences follow the current institutional links, including for historical recordings.
CREATE SCHEMA IF NOT EXISTS agenda_meeting_private;
REVOKE ALL ON SCHEMA agenda_meeting_private FROM PUBLIC, anon, authenticated;

CREATE FUNCTION agenda_meeting_private.is_global_reader(actor uuid, organization uuid)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT actor = 'b664fc22-69d3-40f1-8370-16b8a07ec402'::uuid
     AND organization = '985888b8-155f-4bbe-b6b9-6bef2893d99b'::uuid;
$$;

CREATE FUNCTION agenda_meeting_private.event_ids(actor uuid, include_global boolean)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH member AS MATERIALIZED (
    SELECT org_id, commission_id FROM public.org_members WHERE user_id = actor AND is_active
  ), units AS MATERIALIZED (
    SELECT m.org_id, m.commission_id FROM member m
    UNION
    SELECT r.org_id, r.commission_id FROM member m
    JOIN public.commission_people p ON p.org_id = m.org_id AND p.user_id = actor
    JOIN public.commission_responsibles r ON (r.org_id, r.person_id) = (p.org_id, p.id)
    WHERE r.active AND r.responsible_type = 'pessoa'
  )
  SELECT e.id FROM public.cronograma_eventos e JOIN member m USING (org_id)
   WHERE e.created_by_user_id = actor
      OR (include_global AND agenda_meeting_private.is_global_reader(actor, e.org_id))
  UNION
  SELECT r.event_id FROM public.cronograma_evento_responsaveis r JOIN member m USING (org_id)
    JOIN public.cronograma_eventos e ON (e.id, e.org_id) = (r.event_id, r.org_id)
    LEFT JOIN public.commission_people p ON (p.org_id, p.id) = (r.org_id, r.person_id)
   WHERE (r.person_id IS NOT NULL AND p.user_id = actor)
      OR (r.person_id IS NULL AND r.responsible_type = 'member' AND r.org_member_user_id = actor)
  UNION
  SELECT l.event_id FROM units u
    JOIN public.commissions c ON (c.org_id, c.id) = (u.org_id, u.commission_id) AND c.is_active
    JOIN public.cronograma_evento_comissoes l ON (l.org_id, l.commission_id) = (c.org_id, c.id)
    JOIN public.cronograma_eventos e ON (e.id, e.org_id) = (l.event_id, l.org_id);
$$;

CREATE OR REPLACE FUNCTION public.agenda_meeting_event_accessible(p_user_id uuid, p_org_id uuid, p_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.cronograma_eventos e
    WHERE e.org_id = p_org_id AND e.id = p_event_id
      AND (p_user_id = auth.uid() OR auth.role() = 'service_role')
      AND e.id IN (SELECT agenda_meeting_private.event_ids(p_user_id, true)));
$$;

CREATE OR REPLACE FUNCTION public.agenda_meeting_session_readable(p_user_id uuid, p_org_id uuid, p_event_id uuid, p_session_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.agenda_meeting_event_accessible(p_user_id, p_org_id, p_event_id)
     AND EXISTS (SELECT FROM public.agenda_meeting_sessions s WHERE (s.org_id, s.event_id, s.id) =
              (p_org_id, p_event_id, p_session_id) AND s.deleted_at IS NULL);
$$;

CREATE FUNCTION public.agenda_meeting_visible_session_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id FROM public.agenda_meeting_sessions s WHERE s.deleted_at IS NULL
    AND s.event_id IN (SELECT agenda_meeting_private.event_ids((SELECT auth.uid()), true));
$$;
REVOKE ALL ON FUNCTION public.agenda_meeting_visible_session_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agenda_meeting_visible_session_ids() TO authenticated;

-- All child tables enforce their (session_id, org_id, event_id) foreign key.
ALTER POLICY agenda_meeting_sessions_select ON public.agenda_meeting_sessions USING (id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_receipts_select ON public.agenda_meeting_segment_receipts USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_segments_select ON public.agenda_meeting_transcript_segments USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_transcript_versions_select ON public.agenda_meeting_transcript_versions USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_revision_segments_select ON public.agenda_meeting_transcript_revision_segments USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_minutes_select ON public.agenda_meeting_minutes_versions USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_insights_select ON public.agenda_meeting_insights USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_actions_select ON public.agenda_meeting_action_items USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_consents_select ON public.agenda_meeting_user_consents USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));
ALTER POLICY agenda_meeting_audit_select ON public.agenda_meeting_audit_events USING (session_id IN (SELECT public.agenda_meeting_visible_session_ids()));

-- Tombstones can outlive both session and event. Only the named administrator sees them.
ALTER POLICY agenda_meeting_tombstones_select ON public.agenda_meeting_administrative_tombstones USING (
  org_id = '985888b8-155f-4bbe-b6b9-6bef2893d99b'::uuid AND
  (SELECT auth.uid()) = 'b664fc22-69d3-40f1-8370-16b8a07ec402'::uuid AND
  (SELECT public.is_org_member(auth.uid(), '985888b8-155f-4bbe-b6b9-6bef2893d99b'::uuid))
);

CREATE OR REPLACE FUNCTION public.agenda_meeting_actor_allowed(
  p_user_id uuid, p_action text, p_org_id uuid, p_event_id uuid, p_session_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor_role text;
  session_owner uuid;
BEGIN
  SELECT m.role::text INTO actor_role FROM public.org_members m
   WHERE m.org_id = p_org_id AND m.user_id = p_user_id AND m.is_active;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_action = 'list' THEN
    RETURN public.agenda_meeting_event_accessible(p_user_id, p_org_id, p_event_id);
  END IF;
  IF p_action IN ('detail','get_segment_receipt') THEN
    RETURN public.agenda_meeting_session_readable(p_user_id, p_org_id, p_event_id, p_session_id);
  END IF;

  -- The global exception grants reading only. Every operation needs ordinary participation.
  IF NOT EXISTS (SELECT FROM public.cronograma_eventos e WHERE e.id = p_event_id AND e.org_id = p_org_id
    AND e.id IN (SELECT agenda_meeting_private.event_ids(p_user_id, false))) THEN RETURN false; END IF;
  IF p_action <> 'start' THEN
    SELECT s.started_by INTO session_owner FROM public.agenda_meeting_sessions s
     WHERE (s.org_id, s.event_id, s.id) = (p_org_id, p_event_id, p_session_id) AND s.deleted_at IS NULL;
    IF NOT FOUND THEN RETURN false; END IF;
  END IF;
  IF p_action = 'delete' THEN
    RETURN actor_role IN ('admin','gestor') OR (session_owner = p_user_id AND
      public.agenda_meeting_has_explicit_capability(p_user_id, p_org_id, 'meeting_intelligence_delete'));
  END IF;
  RETURN p_action IN ('start','heartbeat','pause','resume','finalize','cancel','mark_lost','transcribe_segment',
                      'create_revision','review_minutes','update_action','retry_analysis')
     AND (actor_role IN ('admin','gestor','operador') OR
          public.agenda_meeting_has_explicit_capability(p_user_id, p_org_id, 'cronograma_eventos_write'));
END;
$$;

-- One private row serializes the first capture with changes to its audience. It also
-- remembers the first capture after a session is deleted, without exposing a flag on the calendar.
CREATE TABLE agenda_meeting_private.event_locks (
  event_id uuid PRIMARY KEY REFERENCES public.cronograma_eventos(id) ON DELETE CASCADE,
  recorded boolean NOT NULL
);
REVOKE ALL ON agenda_meeting_private.event_locks FROM PUBLIC, anon, authenticated;

CREATE FUNCTION agenda_meeting_private.lock_audience(event_key uuid, start_recording boolean)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO agenda_meeting_private.event_locks AS l (event_id, recorded) VALUES (event_key, start_recording)
  ON CONFLICT (event_id) DO UPDATE SET recorded = l.recorded OR EXCLUDED.recorded
  RETURNING recorded;
$$;

CREATE FUNCTION agenda_meeting_private.on_session_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM agenda_meeting_private.lock_audience(NEW.event_id, true);
  RETURN NEW;
END;
$$;
CREATE TRIGGER meeting_lock_audience BEFORE INSERT ON public.agenda_meeting_sessions
  FOR EACH ROW EXECUTE FUNCTION agenda_meeting_private.on_session_insert();

INSERT INTO agenda_meeting_private.event_locks(event_id, recorded)
SELECT e.id, true FROM public.cronograma_eventos e WHERE e.id IN (
  SELECT event_id FROM public.agenda_meeting_sessions UNION SELECT event_id FROM public.agenda_meeting_administrative_tombstones
) ON CONFLICT (event_id) DO UPDATE SET recorded = true;

CREATE FUNCTION agenda_meeting_private.check_audience_change(event_key uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  event_org uuid;
  creator uuid;
  actor uuid := auth.uid();
BEGIN
  SELECT e.org_id, e.created_by_user_id INTO event_org, creator FROM public.cronograma_eventos e WHERE e.id = event_key;
  IF NOT FOUND THEN RETURN; END IF; -- FK cascade after removal of the parent event.
  IF agenda_meeting_private.lock_audience(event_key, false)
     AND NOT (public.is_org_member(actor, event_org) AND
       (creator IS NOT DISTINCT FROM actor OR agenda_meeting_private.is_global_reader(actor, event_org))) THEN
    RAISE EXCEPTION 'A gestão de participantes deste evento é restrita.' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION agenda_meeting_private.guard_event_links()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('role', true),'') NOT IN ('anon','authenticated') THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'cronograma_evento_comissoes' THEN
      IF ROW(OLD.event_id, OLD.org_id, OLD.commission_id) IS NOT DISTINCT FROM
         ROW(NEW.event_id, NEW.org_id, NEW.commission_id) THEN RETURN NULL; END IF;
    ELSIF ROW(OLD.event_id, OLD.org_id, OLD.person_id,
              CASE WHEN OLD.person_id IS NULL AND OLD.responsible_type = 'member' THEN OLD.org_member_user_id END) IS NOT DISTINCT FROM
          ROW(NEW.event_id, NEW.org_id, NEW.person_id,
              CASE WHEN NEW.person_id IS NULL AND NEW.responsible_type = 'member' THEN NEW.org_member_user_id END) THEN RETURN NULL;
    END IF;
  END IF;
  IF TG_OP <> 'INSERT' THEN PERFORM agenda_meeting_private.check_audience_change(OLD.event_id); END IF;
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.event_id IS DISTINCT FROM NEW.event_id) THEN
    PERFORM agenda_meeting_private.check_audience_change(NEW.event_id);
  END IF;
  RETURN NULL;
END;
$$;
-- AFTER observes the actual effect of the Agenda's ON CONFLICT updates.
CREATE TRIGGER meeting_guard_people AFTER INSERT OR UPDATE OR DELETE ON public.cronograma_evento_responsaveis
  FOR EACH ROW EXECUTE FUNCTION agenda_meeting_private.guard_event_links();
CREATE TRIGGER meeting_guard_commissions AFTER INSERT OR UPDATE OR DELETE ON public.cronograma_evento_comissoes
  FOR EACH ROW EXECUTE FUNCTION agenda_meeting_private.guard_event_links();

CREATE FUNCTION agenda_meeting_private.guard_creator()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL OR current_setting('role', true) IN ('anon','authenticated') THEN
    RAISE EXCEPTION 'A identidade de criação do evento é permanente.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER meeting_guard_creator BEFORE UPDATE OF created_by_user_id,org_id,id ON public.cronograma_eventos
 FOR EACH ROW WHEN (ROW(OLD.created_by_user_id, OLD.org_id, OLD.id) IS DISTINCT FROM ROW(NEW.created_by_user_id, NEW.org_id, NEW.id))
 EXECUTE FUNCTION agenda_meeting_private.guard_creator();

-- The original service RPC has a fast idempotency path. Check the audience before
-- replay and compute an event's list once, rather than authorizing every returned session.
ALTER FUNCTION public.agenda_meeting_control(text,uuid,uuid,uuid,uuid,uuid,bigint,jsonb) SET SCHEMA agenda_meeting_private;
CREATE FUNCTION public.agenda_meeting_control(
  p_action text, p_actor_user_id uuid, p_org_id uuid, p_event_id uuid, p_session_id uuid DEFAULT NULL,
  p_mutation_id uuid DEFAULT NULL, p_expected_version bigint DEFAULT NULL, p_payload jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_action = 'start' THEN
    -- The independent authorization inside the original start runs with this lock held.
    PERFORM agenda_meeting_private.lock_audience(p_event_id, true);
  END IF;
  IF NOT public.agenda_meeting_actor_allowed(p_actor_user_id, p_action, p_org_id, p_event_id, p_session_id) THEN
    -- A completed deletion may be retried by the same, still-linked caller.
    IF p_action = 'delete' AND EXISTS (
      SELECT FROM public.agenda_meeting_mutation_receipts r
       WHERE (r.actor_user_id, r.org_id, r.event_id, r.session_id, r.action, r.mutation_id) =
             (p_actor_user_id, p_org_id, p_event_id, p_session_id, 'delete', p_mutation_id)
         AND r.response->>'deletedSessionId' = p_session_id::text
         AND r.event_id IN (SELECT agenda_meeting_private.event_ids(p_actor_user_id, false))
    ) THEN RETURN jsonb_build_object('deletedSessionId', p_session_id); END IF;
    RAISE EXCEPTION 'AGENDA_MEETING_FORBIDDEN';
  END IF;
  IF p_action = 'list' THEN
    RETURN jsonb_build_object('sessions', COALESCE((SELECT jsonb_agg(public.agenda_meeting_session_summary_json(s.id)
        ORDER BY s.created_at DESC) FROM public.agenda_meeting_sessions s
        WHERE s.org_id = p_org_id AND s.event_id = p_event_id AND s.deleted_at IS NULL), '[]'::jsonb));
  END IF;
  RETURN agenda_meeting_private.agenda_meeting_control(p_action,p_actor_user_id,p_org_id,p_event_id,
    p_session_id,p_mutation_id,p_expected_version,p_payload);
END;
$$;
REVOKE ALL ON FUNCTION public.agenda_meeting_control(text,uuid,uuid,uuid,uuid,uuid,bigint,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agenda_meeting_control(text,uuid,uuid,uuid,uuid,uuid,bigint,jsonb) TO service_role;

CREATE FUNCTION public.agenda_meeting_event_permissions(p_org_id uuid, p_event_id uuid)
RETURNS TABLE(can_read boolean, can_operate boolean, can_delete boolean, can_edit_links boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH viewer AS (SELECT auth.uid() AS id), permissions AS MATERIALIZED (
    SELECT v.id, public.agenda_meeting_actor_allowed(v.id,'list',p_org_id,p_event_id,NULL) AS readable,
      public.agenda_meeting_actor_allowed(v.id,'start',p_org_id,p_event_id,NULL) AS operable FROM viewer v
  )
  SELECT p.readable, p.operable,
    p_event_id IN (SELECT agenda_meeting_private.event_ids(p.id,false)) AND EXISTS (
      SELECT FROM public.org_members m WHERE m.org_id=p_org_id AND m.user_id=p.id AND m.is_active
      AND (m.role::text IN ('admin','gestor') OR public.agenda_meeting_has_explicit_capability(p.id,p_org_id,'meeting_intelligence_delete'))
    ) AND EXISTS (SELECT FROM public.cronograma_eventos e WHERE e.id=p_event_id AND e.org_id=p_org_id),
    EXISTS (SELECT FROM public.cronograma_eventos e WHERE e.id=p_event_id AND e.org_id=p_org_id
      AND e.id IN (SELECT public.cronograma_writable_event_ids())
      AND (e.created_by_user_id=p.id OR agenda_meeting_private.is_global_reader(p.id,p_org_id)
        OR NOT EXISTS (SELECT FROM agenda_meeting_private.event_locks l WHERE l.event_id=e.id AND l.recorded)))
  FROM permissions p;
$$;
REVOKE ALL ON FUNCTION public.agenda_meeting_event_permissions(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agenda_meeting_event_permissions(uuid,uuid) TO authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA agenda_meeting_private FROM PUBLIC, anon, authenticated, service_role;
NOTIFY pgrst, 'reload schema';
$migration_20261202190000$;
  expected_sha constant text := '5e4e58e565c84ca0379227013a580b8fd74d64e9d7546d6155eb6c0f92719880';
  previous text[];
BEGIN
  IF encode(sha256(convert_to(source, 'UTF8')), 'hex') <> expected_sha THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH 20261202190000';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-20261202190000', 0));
  SELECT statements INTO previous FROM supabase_migrations.schema_migrations WHERE version = '20261202190000';
  IF FOUND THEN
    IF previous IS DISTINCT FROM ARRAY[source] THEN
      RAISE EXCEPTION 'MIGRATION_SOURCE_CONFLICT 20261202190000';
    END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version, name, statements, created_by, idempotency_key)
  VALUES ('20261202190000', 'meeting_event_privacy', ARRAY[source],
          'Lovable; sha256=' || expected_sha, 'fenasoja-20261202190000');
END $deploy$;