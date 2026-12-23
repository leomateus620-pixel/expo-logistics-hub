-- The API never grants table access. The owner of SECURITY DEFINER gateways
-- can read the narrow institutional/physical projections and write only here.
create schema infra;
revoke all on schema infra from public, anon, authenticated, service_role;
alter default privileges in schema infra revoke execute on functions from public;
alter default privileges in schema infra revoke all on tables from public, anon, authenticated, service_role;

create table infra.contexts (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null references public.organizations(id),
 project_id uuid not null references public.map_projects(id),
 edition integer not null check(edition between 2000 and 2200),
 opens_on date, closes_on date, enabled boolean not null default true,
 intake boolean not null default false, external_metering boolean not null default true,
 emergency text, numbering_scope text, revision bigint not null default 0,
 updated_at timestamptz not null default now(), updated_by uuid default auth.uid(),
 unique(project_id,edition), check(closes_on>=opens_on)
);
-- A general public link can resolve only one explicitly enabled park and edition.
create unique index infra_single_intake on infra.contexts(intake) where intake and enabled;
insert into infra.contexts(org_id,project_id,edition)
select org_id,id,2028 from public.map_projects where id='0538d132-34dd-4347-a33c-526edac7339c' and not is_archived;

create table infra.grants(
 context_id uuid not null references infra.contexts,
 actor uuid not null references auth.users,
 task text not null check(task in ('central','coord','field','stock','adjust','technical','safety','cost','office','issue','templates','audit')),
 active boolean not null, reason text not null, granted_by uuid not null default auth.uid(),
 updated_at timestamptz not null default now(),primary key(context_id,actor,task)
);
create table infra.commands(
 context_id uuid not null references infra.contexts,
 actor text not null, operation text not null, command_id uuid not null,
 fingerprint bytea not null, result jsonb, at timestamptz not null default clock_timestamp(),
 primary key(context_id,actor,operation,command_id)
);
create table infra.audit_events(
 id bigint generated always as identity primary key,context_id uuid not null references infra.contexts,
 actor uuid default auth.uid(), operation text not null, command_id uuid not null, resource uuid,
 reason text, at timestamptz not null default clock_timestamp()
);
create index infra_audit_resource on infra.audit_events(context_id,resource,at);
create table infra.settings_versions(
 context_id uuid not null references infra.contexts,version bigint not null,
 emergency text,numbering_scope text,intake boolean not null,external_metering boolean not null,
 author uuid not null default auth.uid(),at timestamptz not null default now(),primary key(context_id,version)
);
create table infra.rate_limits(
 fingerprint bytea not null, period timestamptz not null, hits int not null,
 primary key(period,fingerprint)
);

create function infra.require(ok boolean, message text) returns void
language plpgsql immutable set search_path='' as $$
begin
 if ok is not true then raise exception using errcode='P0001',message=message; end if;
end $$;
create function infra.required(d jsonb,k text,max_length integer default 200) returns text
language plpgsql immutable set search_path='' as $$
declare v text:=btrim(d->>k);
begin
 perform infra.require(jsonb_typeof(d->k)='string' and length(v) between 1 and max_length,
   'Confira o preenchimento dos campos obrigatórios e o tamanho do texto.');
 return v;
end $$;
create function infra.version(current_version bigint,d jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
 if current_version is null or (d->>'version')::bigint is distinct from current_version then
  raise exception using errcode='PT409', message='Outro usuário alterou este registro. Atualize e confira os dados antes de tentar de novo.';
 end if;
end $$;
create function infra.today() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'America/Sao_Paulo')::date
$$;
create function infra.digest(value text) returns bytea language sql immutable strict set search_path='' as $$
 select sha256(convert_to(value,'UTF8'))
$$;
create function infra.session_ok() returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and coalesce((public.fenasoja_session_status()->>'remaining_ms')::numeric,0)>0
$$;
-- Membership never grants access to prices, private assessments or signatures.
create function infra.rights(c uuid, u uuid) returns text[] language sql stable set search_path='' as $$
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
  union select 'grant' from roles where admin
  union select 'coord' from roles where lead
  union select 'field' from roles where exists(select from people)
  union select task from infra.grants where context_id=c and actor=u and active and exists(select from roles)
 )
 select array(select t from permissions union select 'central' from permissions where t='coord' order by 1)
$$;
create function infra.authorize(c uuid,task text default 'view') returns text[]
language plpgsql stable set search_path='' as $$
declare r text[];
begin
 if infra.session_ok() then r:=infra.rights(c,auth.uid()); end if;
 if coalesce(task=any(r),false) is false then
   raise exception using errcode='42501',message='Acesso indisponível para esta tarefa ou edição.';
 end if;
 return r;
end $$;
create function infra.start_command(c uuid,who_key text,a text,k uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare prev infra.commands; h bytea:=infra.digest(d::text);
begin
 perform infra.require(k is not null and jsonb_typeof(d)='object' and length(d::text)<=case when a in ('file','public_file') then 5650000 else 2000000 end,'Comando inválido.');
 insert into infra.commands(context_id,actor,operation,command_id,fingerprint) values(c,who_key,a,k,h)
 on conflict do nothing;
 if found then return null; end if;
 select * into strict prev from infra.commands where context_id=c and actor=who_key and operation=a and command_id=k;
 if prev.fingerprint<>h then
  raise exception using errcode='PT409',message='Esta operação já foi confirmada com outros dados. Revise o envio.';
 end if;
 return prev.result;
end $$;
create function infra.finish_command(c uuid,who_key text,a text,k uuid,receipt jsonb,why text default null) returns jsonb
language plpgsql set search_path='' as $$
begin
 perform infra.require(receipt is not null,'Operação sem confirmação.');
 update infra.commands set result=receipt where context_id=c and actor=who_key and operation=a and command_id=k;
 insert into infra.audit_events(context_id,operation,command_id,resource,reason)
 values(c,a,k,(receipt->>'id')::uuid,left(why,500));
 update infra.contexts set revision=revision+1,updated_at=clock_timestamp() where id=c;
 return receipt;
end $$;

create function infra.configure(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare ctx infra.contexts; target uuid:=(d->>'actor')::uuid; dest uuid;
begin
 select * into strict ctx from infra.contexts where id=c for update;
 if a='grant' then
  perform infra.authorize(c,'grant');
  perform infra.require('view'=any(infra.rights(c,target)),'A pessoa precisa de acesso prévio à comissão.');
  insert into infra.grants(context_id,actor,task,active,reason)
  values(c,target,d->>'task',(d->>'active')::boolean,infra.required(d,'reason',500))
  on conflict(context_id,actor,task) do update set active=excluded.active,reason=excluded.reason,granted_by=auth.uid(),updated_at=now();
  return jsonb_build_object('id',target,'task',d->>'task','active',d->'active');
 end if;
 perform infra.authorize(c,'coord');
 if a='edition' then
  insert into infra.contexts(org_id,project_id,edition,opens_on,closes_on)
  values(ctx.org_id,ctx.project_id,(d->>'edition')::int,(d->>'opens_on')::date,(d->>'closes_on')::date) returning id into dest;
  return jsonb_build_object('id',dest);
 end if;
 perform infra.version(ctx.revision,d);
 perform infra.require(a='settings','Ação indisponível.');
 update infra.contexts set
  intake=coalesce((d->>'intake')::boolean,intake),
  emergency=case when d?'emergency' then nullif(btrim(d->>'emergency'),'') else emergency end,
  external_metering=coalesce((d->>'external_metering')::boolean,external_metering),
  numbering_scope=coalesce(nullif(btrim(d->>'numbering_scope'),''),numbering_scope),
  opens_on=coalesce((d->>'opens_on')::date,opens_on),closes_on=coalesce((d->>'closes_on')::date,closes_on),updated_by=auth.uid()
 where id=c returning * into ctx;
 insert into infra.settings_versions(context_id,version,emergency,numbering_scope,intake,external_metering)
 values(c,ctx.revision+1,ctx.emergency,ctx.numbering_scope,ctx.intake,ctx.external_metering);
 return jsonb_build_object('id',c);
end $$;
-- A new document version is a new identity, with its own approval.
create table infra.templates(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 kind text not null check(kind in ('load','letter','loan','preventive','risk')),
 title text not null,body text not null,version int not null check(version>0),
 approved_at timestamptz,approved_by uuid,created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,kind,version),
 check((approved_at is null)=(approved_by is null)),check(length(btrim(body)) between 1 and 24000)
);
-- Each deployment finishes the private relations with default-deny RLS.
create function infra.seal() returns void language plpgsql set search_path='' as $$
declare rel regclass;
begin
 for rel in select oid::regclass from pg_class where relnamespace='infra'::regnamespace and relkind='r' and not relrowsecurity loop
  execute format('alter table %s enable row level security',rel);
 end loop;
 revoke all on all tables in schema infra from public, anon, authenticated, service_role;
 revoke all on all sequences in schema infra from public, anon, authenticated, service_role;
 revoke all on all functions in schema infra from public, anon, authenticated, service_role;
end $$;
select infra.seal();
