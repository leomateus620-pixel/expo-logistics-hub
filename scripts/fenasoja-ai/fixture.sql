-- Local supplement to scripts/agenda-restaurant/db-fixture.sql.
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('session_id',current_setting('qa.sid',true)) $$;
CREATE FUNCTION public.fenasoja_session_status() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('remaining_ms',600000) $$;
CREATE TABLE public.cronograma_planning_viewers(org_id uuid,user_id uuid);
CREATE TABLE public.cronograma_location_watchers(org_id uuid,user_id uuid,location_code text);
CREATE FUNCTION public.cronograma_location_watcher(_user_id uuid,_event_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (SELECT FROM public.cronograma_eventos e JOIN public.cronograma_location_watchers w
   ON w.org_id=e.org_id AND e.location_code=w.location_code WHERE e.id=_event_id AND w.user_id=_user_id) $$;
ALTER TABLE public.commissions ADD COLUMN is_legacy boolean DEFAULT false, ADD COLUMN unit_type text DEFAULT 'comissao';
ALTER TABLE public.commission_responsibles ADD COLUMN org_id uuid, ADD COLUMN person_id uuid,
 ADD COLUMN responsible_type text DEFAULT 'pessoa', ADD COLUMN relationship_role text DEFAULT 'principal';
CREATE TABLE public.commission_people(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, display_name text, user_id uuid);
ALTER TABLE public.cronograma_evento_responsaveis ADD COLUMN person_id uuid, ADD COLUMN updated_at timestamptz DEFAULT now();
CREATE TABLE public.cronograma_subevento_responsaveis(subevent_id uuid,org_id uuid,org_member_user_id uuid,
 responsible_type text,created_at timestamptz DEFAULT now());
ALTER TABLE public.org_members ADD COLUMN commission_id uuid, ADD COLUMN is_core_team boolean DEFAULT false;
DROP POLICY qa_source_visibility ON public.cronograma_eventos;
DROP POLICY qa_commission_link_write ON public.cronograma_evento_comissoes;
ALTER TABLE public.cronograma_evento_responsaveis ENABLE ROW LEVEL SECURITY;
DROP FUNCTION public._cronograma_apply_event_responsibles(uuid,uuid,jsonb);
CREATE TABLE public.financial_access_roster(user_id uuid,org_id uuid, active boolean);
CREATE FUNCTION public.financial_can(_org_id uuid,_capability text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.financial_access_roster WHERE user_id=auth.uid() AND org_id=_org_id AND active) $$;
CREATE FUNCTION public.map_has_explicit_capability(_org_id uuid,_capability text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.get_user_org_role(auth.uid(),_org_id) IN ('admin','gestor') OR
 EXISTS(SELECT FROM public.user_capabilities WHERE org_id=_org_id AND user_id=auth.uid() AND capability=_capability) $$;
CREATE FUNCTION public.can_view_commercial_map(_org_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.map_has_explicit_capability(_org_id,'map.view') $$;
CREATE TABLE public.qa_president(user_id uuid,org_id uuid,scopes jsonb);
CREATE FUNCTION public.president_map_scopes(p_org_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT scopes FROM public.qa_president WHERE user_id=auth.uid() AND org_id=p_org_id),'[]') $$;
GRANT SELECT ON public.commission_people,public.cronograma_subevento_responsaveis,public.cronograma_location_watchers,
 public.financial_access_roster,public.qa_president TO authenticated;
CREATE POLICY cronograma_evento_logs_select ON public.cronograma_evento_logs FOR SELECT TO authenticated USING(false);
ALTER TABLE public.commission_people ADD COLUMN avatar_path text, ADD COLUMN legacy_photo text;
CREATE TABLE IF NOT EXISTS public.cronograma_evento_anexos(id uuid,event_id uuid);
CREATE TABLE IF NOT EXISTS public.cronograma_unidade_anexos(id uuid,commission_id uuid);
GRANT SELECT ON public.cronograma_evento_anexos, public.cronograma_unidade_anexos TO authenticated;
