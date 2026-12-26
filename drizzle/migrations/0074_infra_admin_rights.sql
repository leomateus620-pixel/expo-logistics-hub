-- Only the actual admin role of the current organization inherits all tasks.
-- The context, project and membership checks, and the caller's session gate remain mandatory.
create or replace function infra.rights(c uuid, u uuid) returns text[] language sql stable set search_path='' as $$
 with m as (
  select ctx.org_id,om.role::text role
  from infra.contexts ctx join public.map_projects mp on mp.id=ctx.project_id and mp.org_id=ctx.org_id and not mp.is_archived
   join public.org_members om on om.org_id=ctx.org_id and om.is_active and om.user_id=u
  where ctx.id=c and ctx.enabled
 ), caps as (
  select capability::text k from public.user_capabilities join m using(org_id) where user_id=u
 ), people as (
  select r.relationship_role::text rel from m join public.commissions a using(org_id)
   join public.commission_responsibles r on r.org_id=m.org_id and r.commission_id=a.id and r.active
   join public.commission_people p on p.org_id=m.org_id and p.id=r.person_id
  where a.is_active and a.slug in ('infraestrutura','infraestrutura-e-seguranca-do-trabalho') and p.user_id=u
 ), roles as (
  select role='admin' admin,role in ('admin','gestor') or exists(select from people where rel in ('principal','corresponsavel','copresidente')) lead
  from m where role in ('admin','gestor') or exists(select from people) or exists(
   select from caps where k in ('infraestrutura_access','admin_access','full_access'))
 ), permissions as (
  select 'view' t from roles
  -- Derive every Infrastructure task from active organization administration.
  -- Never materialize a grant that would survive demotion, expiry or an org switch.
  union select unnest(array['grant','central','coord','field','stock','adjust','technical',
    'safety','cost','office','issue','templates','audit']::text[]) from roles where admin
  union select 'coord' from roles where lead
  union select 'field' from roles where exists(select from people)
  union select task from infra.grants where context_id=c and actor=u and active and exists(select from roles)
 )
 select array(select t from permissions union select 'central' from permissions where t='coord' order by 1)
$$;
--> statement-breakpoint
revoke all on function infra.rights(uuid,uuid) from public,anon,authenticated,service_role;
--> statement-breakpoint
-- Keep reviewers local and unique, including admins without a manual safety grant.
-- Only the individual explicitly assigned in the matrix may give the opinion.
create or replace function infra.reviewer_list(c uuid) returns table(id uuid,label text)
language sql stable set search_path='' as $$
 select m.user_id,m.nome_exibicao
 from infra.contexts x join public.org_members m on m.org_id=x.org_id and m.is_active
 where x.id=c and (m.role::text='admin' or exists (
   select from infra.grants g where g.context_id=c and g.actor=m.user_id and g.task='safety' and g.active
 )) and 'safety'=any(infra.rights(c,m.user_id))
$$;
--> statement-breakpoint
revoke all on function infra.reviewer_list(uuid) from public,anon,authenticated,service_role;
