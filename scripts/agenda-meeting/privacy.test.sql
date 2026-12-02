\set ON_ERROR_STOP on
-- Run with psql -X -f scripts/agenda-meeting/privacy.test.sql on an empty, disposable PostgreSQL database.
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.organizations') IS NOT NULL THEN RAISE EXCEPTION 'An empty test database is required'; END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
END $$;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE SCHEMA cron;
CREATE TABLE cron.job(jobname text, jobid bigint);
CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS 'SELECT 0::bigint';
CREATE FUNCTION cron.unschedule(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT true';
CREATE PUBLICATION supabase_realtime;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
  $$SELECT nullif(current_setting('request.jwt.claim.role',true),'')$$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon,service_role;
CREATE TABLE organizations(id uuid PRIMARY KEY);
CREATE TABLE org_members(org_id uuid, user_id uuid, role text, is_active boolean DEFAULT true, commission_id uuid, nome_exibicao text, PRIMARY KEY(org_id,user_id));
CREATE TABLE commissions(id uuid PRIMARY KEY, org_id uuid, is_active boolean DEFAULT true);
CREATE TABLE commission_people(id uuid PRIMARY KEY, org_id uuid, user_id uuid);
CREATE TABLE commission_responsibles(commission_id uuid, org_id uuid, person_id uuid, responsible_type text DEFAULT 'pessoa', active boolean DEFAULT true);
CREATE TABLE user_capabilities(org_id uuid,user_id uuid,capability text);
CREATE TABLE cronograma_eventos(id uuid PRIMARY KEY, org_id uuid, created_by_user_id uuid, title text, description text, location text,
  start_date date, end_date date, start_time time, end_time time, status text, UNIQUE(id,org_id));
CREATE TABLE cronograma_evento_responsaveis(org_id uuid, event_id uuid REFERENCES cronograma_eventos ON DELETE CASCADE, person_id uuid, org_member_user_id uuid,
 responsible_type text DEFAULT 'member', name_snapshot text, role text, is_primary boolean DEFAULT false, created_at timestamptz DEFAULT now());
CREATE TABLE cronograma_evento_comissoes(org_id uuid, event_id uuid REFERENCES cronograma_eventos ON DELETE CASCADE, commission_id uuid,
 commission_slug text, commission_name_snapshot text, relation_role text, created_at timestamptz DEFAULT now(), UNIQUE(event_id,commission_id));
CREATE FUNCTION public.is_org_member(u uuid,o uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
  $$SELECT EXISTS(SELECT FROM public.org_members WHERE (org_id,user_id)=(o,u) AND is_active)$$;
CREATE FUNCTION public.get_user_org_role(u uuid,o uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER AS
  $$SELECT role FROM public.org_members WHERE (org_id,user_id)=(o,u) AND is_active$$;
-- All active fixture members can see the calendar. Ordinary editors may update its events.
CREATE FUNCTION public.cronograma_scoped_event_visible(uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
CREATE FUNCTION public.cronograma_writable_event_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER AS
  $$SELECT e.id FROM public.cronograma_eventos e JOIN public.org_members m USING (org_id) WHERE m.user_id=auth.uid() AND m.is_active AND m.role IN ('admin','gestor','operador')$$;
GRANT SELECT,UPDATE ON cronograma_eventos TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON cronograma_evento_responsaveis,cronograma_evento_comissoes TO authenticated;

\ir ../../supabase/migrations/20260813234500_create_agenda_meeting_intelligence_v2.sql
\ir ../../supabase/migrations/20260814224558_1f22322b-8dff-4084-8c60-5a476532fd1f.sql
-- Historical audio pipeline already installed in Fenasoja Log.
\ir ../../drizzle/migrations/0028_meeting_audio_gemini_sol_pipeline.sql
\ir ../../drizzle/migrations/0029_meeting_preserve_uploaded_audio_on_gaps.sql

CREATE FUNCTION pg_temp.id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
CREATE FUNCTION pg_temp.org() RETURNS uuid LANGUAGE sql AS $$SELECT '985888b8-155f-4bbe-b6b9-6bef2893d99b'::uuid$$;
CREATE FUNCTION pg_temp.leonardo() RETURNS uuid LANGUAGE sql AS $$SELECT 'b664fc22-69d3-40f1-8370-16b8a07ec402'::uuid$$;
CREATE FUNCTION pg_temp.check_ok(ok boolean, scenario text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAILED %',scenario; END IF; END $$;
INSERT INTO organizations VALUES (pg_temp.org()),(pg_temp.id(900));
INSERT INTO org_members(org_id,user_id,role,is_active,nome_exibicao)
SELECT pg_temp.org(),pg_temp.id(n),actor_role,active,'Mesmo nome' FROM (VALUES
  (1,'gestor',true),(2,'leitura',true),(3,'leitura',true),(4,'leitura',true),
  (5,'admin',true),(6,'gestor',true),(7,'leitura',true),(8,'leitura',false),(9,'operador',true),
  (10,'leitura',true),(11,'leitura',true)) v(n,actor_role,active);
INSERT INTO org_members(org_id,user_id,role) VALUES
 (pg_temp.org(),pg_temp.leonardo(),'admin'),(pg_temp.id(900),pg_temp.leonardo(),'admin'),(pg_temp.id(900),pg_temp.id(12),'admin');
INSERT INTO commissions VALUES(pg_temp.id(20),pg_temp.org(),true),(pg_temp.id(21),pg_temp.org(),true);
UPDATE org_members SET commission_id=pg_temp.id(20) WHERE user_id=pg_temp.id(3);
INSERT INTO commission_people VALUES(pg_temp.id(22),pg_temp.org(),pg_temp.id(4)),(pg_temp.id(23),pg_temp.org(),pg_temp.id(10));
INSERT INTO commission_responsibles(commission_id,org_id,person_id) VALUES (pg_temp.id(20),pg_temp.org(),pg_temp.id(22));
INSERT INTO cronograma_eventos(id,org_id,created_by_user_id,title) VALUES
 (pg_temp.id(30),pg_temp.org(),pg_temp.id(1),'Evento com Meet'),
 (pg_temp.id(31),pg_temp.org(),pg_temp.id(1),'Evento novo'),
 (pg_temp.id(32),pg_temp.id(900),pg_temp.id(12),'Outra organização');
INSERT INTO cronograma_evento_responsaveis(org_id,event_id,org_member_user_id)
SELECT pg_temp.org(),pg_temp.id(30),pg_temp.id(n) FROM (VALUES(2),(8)) members(n);
INSERT INTO cronograma_evento_responsaveis(org_id,event_id,person_id,org_member_user_id)
 VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(23),pg_temp.id(11));
INSERT INTO cronograma_evento_comissoes(org_id,event_id,commission_id) VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(20));
INSERT INTO agenda_meeting_sessions(id,org_id,event_id,started_by,client_session_key,event_context) VALUES
 (pg_temp.id(40),pg_temp.org(),pg_temp.id(30),pg_temp.id(9),pg_temp.id(41),'{"title":"Fixture"}'),
 (pg_temp.id(42),pg_temp.id(900),pg_temp.id(32),pg_temp.id(12),pg_temp.id(43),'{"title":"Fixture B"}');
INSERT INTO agenda_meeting_transcript_versions(id,session_id,org_id,event_id,version,kind,transcript_text,content_hash)
 VALUES(pg_temp.id(50),pg_temp.id(40),pg_temp.org(),pg_temp.id(30),1,'canonical','Texto fictício',repeat('a',64));
INSERT INTO agenda_meeting_minutes_versions(session_id,org_id,event_id,transcript_version_id,version,title,summary,minutes_markdown,transcript_coverage,prompt_version,schema_version)
 VALUES(pg_temp.id(40),pg_temp.org(),pg_temp.id(30),pg_temp.id(50),1,'Ata','Resumo','Ata de teste','complete','1','1');

INSERT INTO agenda_meeting_audit_events(session_id,org_id,event_id,actor_kind,action,entity_type)
 VALUES(pg_temp.id(40),pg_temp.org(),pg_temp.id(30),'service','created','session');
INSERT INTO agenda_meeting_administrative_tombstones(org_id,event_id,session_id,deletion_scope,session_version,capture_state,processing_state,event_context_hash,session_created_at)
 VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(60),'session',1,'cancelled','cancelled',repeat('a',64),now());

\ir ../../supabase/migrations/20261202190000_meeting_event_privacy.sql
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
DO $$
DECLARE actor uuid; allowed boolean; actual boolean; n integer;
BEGIN
  FOREACH n IN ARRAY ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,99] LOOP
    actor := CASE WHEN n=99 THEN pg_temp.leonardo() ELSE pg_temp.id(n) END;
    allowed := n IN (1,2,3,4,10,99);
    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM pg_temp.check_ok((SELECT can_read=allowed FROM agenda_meeting_event_permissions(pg_temp.org(),pg_temp.id(30))), 'permission for actor '||n);
    PERFORM pg_temp.check_ok(agenda_meeting_authorize('list',pg_temp.org(),pg_temp.id(30),NULL)=allowed,'list '||n);
    PERFORM pg_temp.check_ok(agenda_meeting_authorize('detail',pg_temp.org(),pg_temp.id(30),pg_temp.id(40))=allowed,'detail and export '||n);
    SELECT EXISTS(SELECT FROM agenda_meeting_sessions WHERE id=pg_temp.id(40)) INTO actual;
    PERFORM pg_temp.check_ok(actual=allowed,'sessions '||n);
    SELECT EXISTS(SELECT FROM agenda_meeting_transcript_versions WHERE id=pg_temp.id(50)) INTO actual;
    PERFORM pg_temp.check_ok(actual=allowed,'transcripts '||n);
    SELECT EXISTS(SELECT FROM agenda_meeting_minutes_versions WHERE session_id=pg_temp.id(40)) INTO actual;
    PERFORM pg_temp.check_ok(actual=allowed,'minutes '||n);
    PERFORM pg_temp.check_ok(EXISTS(SELECT FROM agenda_meeting_audit_events WHERE session_id=pg_temp.id(40))=allowed,'audit '||n);
    PERFORM pg_temp.check_ok(EXISTS(SELECT FROM agenda_meeting_administrative_tombstones)=(n=99),'deletion history '||n);
    PERFORM pg_temp.check_ok(NOT agenda_meeting_authorize('detail',pg_temp.org(),pg_temp.id(30),pg_temp.id(42)),'foreign session');
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub',pg_temp.leonardo()::text,true);
  PERFORM pg_temp.check_ok(NOT agenda_meeting_authorize('start',pg_temp.org(),pg_temp.id(30),NULL),'read exception is read only');
  PERFORM pg_temp.check_ok(NOT agenda_meeting_authorize('list',pg_temp.id(900),pg_temp.id(32),NULL),'exception limited to Fenasoja');
  PERFORM set_config('request.jwt.claim.sub',pg_temp.id(5)::text,true);
  UPDATE cronograma_eventos SET title='Horário revisado' WHERE id=pg_temp.id(30);
  INSERT INTO cronograma_evento_comissoes(org_id,event_id,commission_id,relation_role) VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(20),'principal')
    ON CONFLICT(event_id,commission_id) DO UPDATE SET relation_role=EXCLUDED.relation_role;
  BEGIN
    INSERT INTO cronograma_evento_responsaveis(org_id,event_id,org_member_user_id) VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(5));
    RAISE EXCEPTION 'unexpected invitation success';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE cronograma_eventos SET created_by_user_id=pg_temp.id(5) WHERE id=pg_temp.id(30);
    RAISE EXCEPTION 'unexpected creator change';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO cronograma_evento_responsaveis(org_id,event_id,org_member_user_id) VALUES(pg_temp.org(),pg_temp.id(31),pg_temp.id(5));
  PERFORM set_config('request.jwt.claim.sub',pg_temp.id(1)::text,true);
  DELETE FROM cronograma_evento_responsaveis WHERE event_id=pg_temp.id(30) AND org_member_user_id=pg_temp.id(2);
  PERFORM set_config('request.jwt.claim.sub',pg_temp.id(2)::text,true);
  PERFORM pg_temp.check_ok(NOT EXISTS(SELECT FROM agenda_meeting_minutes_versions),'revocation');
  PERFORM set_config('request.jwt.claim.sub',pg_temp.leonardo()::text,true);
  INSERT INTO cronograma_evento_responsaveis(org_id,event_id,org_member_user_id) VALUES(pg_temp.org(),pg_temp.id(30),pg_temp.id(2));
END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true), set_config('request.jwt.claim.sub','',true);
DO $$
DECLARE
  o uuid := pg_temp.org();
  creator uuid := pg_temp.id(1);
  outsider uuid := pg_temp.id(5);
  event_a uuid := pg_temp.id(30);
  event_b uuid := pg_temp.id(31);
  session_a uuid := pg_temp.id(40);
  response jsonb;
  new_session uuid;
BEGIN
  response := agenda_meeting_control('list',pg_temp.id(3),o,event_a);
  PERFORM pg_temp.check_ok(jsonb_array_length(response->'sessions')=1,'linked commission list');
  response := agenda_meeting_control('detail',pg_temp.leonardo(),o,event_a,session_a);
  PERFORM pg_temp.check_ok(response->'session'->>'id'=session_a::text,'global reader detail');
  PERFORM pg_temp.check_ok(agenda_meeting_control('list',creator,o,event_b)->'sessions'='[]'::jsonb,'empty linked meeting list');
  BEGIN
    PERFORM agenda_meeting_control('list',outsider,o,event_a);
    RAISE EXCEPTION 'unexpected service list';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'AGENDA_MEETING_FORBIDDEN' THEN RAISE; END IF; END;
  BEGIN
    PERFORM agenda_meeting_control('detail',creator,o,event_b,session_a);
    RAISE EXCEPTION 'unexpected cross-event detail';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'AGENDA_MEETING_FORBIDDEN' THEN RAISE; END IF; END;
  BEGIN
    PERFORM agenda_meeting_control_v3('regenerate_report',pg_temp.leonardo(),o,event_a,session_a,pg_temp.id(65));
    RAISE EXCEPTION 'unexpected unlinked mutation';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'AGENDA_MEETING_FORBIDDEN' THEN RAISE; END IF; END;
  response := agenda_meeting_control('start',creator,o,event_b,NULL,pg_temp.id(67),NULL,
    '{"consentConfirmed":true,"participantsInformed":true,"consentPolicyVersion":"1"}');
  new_session := (response->'session'->>'id')::uuid;
  PERFORM pg_temp.check_ok(new_session IS NOT NULL,'first authorized recording');
  PERFORM pg_temp.check_ok(jsonb_array_length(agenda_meeting_control('list',creator,o,event_b)->'sessions')=1,'stored new recording');
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claim.sub',pg_temp.id(5)::text,true);
DO $$ BEGIN
  BEGIN
    INSERT INTO cronograma_evento_comissoes(org_id,event_id,commission_id) VALUES(pg_temp.org(),pg_temp.id(31),pg_temp.id(21));
    RAISE EXCEPTION 'unexpected commission addition after recording';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE commission_responsibles SET active=false WHERE commission_id=pg_temp.id(20);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.id(4)::text,true);
SELECT pg_temp.check_ok(NOT EXISTS(SELECT FROM agenda_meeting_sessions),'commission membership revoked');
RESET ROLE;
SELECT pg_temp.check_ok(NOT has_function_privilege('anon','public.agenda_meeting_event_permissions(uuid,uuid)','EXECUTE'),'anonymous');
SELECT pg_temp.check_ok(NOT has_schema_privilege('authenticated','agenda_meeting_private','USAGE'),'private helpers');
SELECT pg_temp.check_ok(NOT has_function_privilege('authenticated','public.agenda_meeting_control(text,uuid,uuid,uuid,uuid,uuid,bigint,jsonb)','EXECUTE'),'service RPC');
ROLLBACK;
