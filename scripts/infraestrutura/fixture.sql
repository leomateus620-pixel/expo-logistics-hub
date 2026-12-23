-- Only loaded by local-db.mjs into a newly created database on a private Unix socket.
create schema auth;
create schema storage;
create schema gastro_private;
do $$ begin
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
create function public.fenasoja_session_status() returns jsonb stable language sql as $$
 select jsonb_build_object('remaining_ms',case when auth.uid() is null or current_setting('fixture.expired',true)='yes' then 0 else 3600000 end)
$$;
grant usage on schema auth, storage to authenticated, anon;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner_id text,created_at timestamptz default now(),unique(bucket_id,name));
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create table public.organizations(id uuid primary key,nome text);
create table public.org_members(id uuid default gen_random_uuid(),org_id uuid,user_id uuid,role text,is_active bool default true,nome_exibicao text,cargo text);
create table public.user_capabilities(id uuid default gen_random_uuid(),org_id uuid,user_id uuid,capability text);
create table public.commissions(id uuid primary key,org_id uuid,slug text,nome text,is_active bool default true,unit_type text default 'comissao',is_official bool default true,is_legacy bool default false,display_order int default 1);
create table public.commission_people(id uuid primary key, org_id uuid, user_id uuid,display_name text,version int default 1);
create table public.commission_responsibles(id uuid default gen_random_uuid(),org_id uuid,commission_id uuid,person_id uuid,user_id uuid,active boolean default true,relationship_role text default 'integrante',display_order int default 1,version int default 1);
create table public.map_projects(id uuid primary key,org_id uuid,name text,active_version int,reference_revision text,coordinate_system text,reference_width numeric, reference_height numeric,is_archived bool default false,is_published bool default true);
create table public.map_calibrations(id uuid primary key,project_id uuid,status text,version int,map_units_per_meter numeric,point_a jsonb,point_b jsonb,known_distance_meters numeric,image_offset_x numeric,image_offset_y numeric,image_scale_x numeric,image_scale_y numeric,image_rotation_degrees numeric,created_at timestamptz default now());
create table public.map_layers(id uuid primary key,project_id uuid,name text,layer_key text,color text,is_visible boolean,sort_order integer,opacity numeric);
create table public.map_segments(id uuid primary key,project_id uuid,slug text,is_active boolean);
create table public.map_entities(id uuid primary key, project_id uuid,layer_id uuid,parent_entity_id uuid,public_identifier text,name text,classification text,verification_status text,metadata jsonb, is_sellable boolean,is_archived boolean default false,updated_at timestamptz default now(),segment_id uuid);
create table public.map_entity_geometries(id uuid default gen_random_uuid(),project_id uuid,entity_id uuid,geometry jsonb,version int,calibration_version int,rotation numeric,elevation numeric,extrusion_height numeric,is_current bool default true,updated_at timestamptz default now());
create index on public.map_entity_geometries(entity_id);
create table public.commercial_lots(id uuid primary key,project_id uuid,entity_id uuid,public_identifier text,block text,lot_number text,display_name text,official_area_sqm numeric,frontage_meters numeric,depth_meters numeric,is_covered boolean default false,commercial_unit text,archived_at timestamptz,commercial_package_principal_lot_id uuid,cession_id uuid,updated_at timestamptz default now());
create table public.map_lot_lineage(source_lot_id uuid,target_lot_id uuid,relationship text);
create table public.lot_sales(id uuid,lot_id uuid,status text,reverted_at timestamptz);
create table public.lot_sale_order_items(id uuid,order_id uuid,lot_id uuid,sale_id uuid,contract_state text,cancelled_at timestamptz,created_at timestamptz);
create table public.lot_sale_orders(id uuid,project_id uuid,status text,exhibitor_id uuid,reverted_at timestamptz);
create table public.commercial_space_cessions(id uuid,project_id uuid,exhibitor_id uuid);
create table public.commercial_exhibitors(id uuid primary key,org_id uuid,name text,trade_name text);
create table public.gastro_operator_links(id uuid default gen_random_uuid(),lot_id uuid,project_id uuid,supplier_id uuid,starts_on date,ends_on date);
create table gastro_private.points(id uuid primary key,project_id uuid,entity_id uuid,public_identifier text,name text,structure_id uuid,structure_code text,structure_name text,physical_reference text,"precision" text,commercial_operator_id uuid,contracted_on date);

create function public.fake(n int) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
insert into organizations values(fake(102),'Parque • Ensaio'),(fake(202),'Segundo escopo');
insert into auth.users select fake(i) from generate_series(1,12) i;
insert into org_members(org_id,user_id,role,nome_exibicao)
 select fake(case when i=5 then 202 else 102 end),fake(i),case when i in (1,5) then 'admin' when i=6 then 'gestor' else 'leitura' end, 'Pessoa de teste '||i from generate_series(1,12) i;
insert into user_capabilities(org_id,user_id,capability) values(fake(102),fake(3),'map.view'),(fake(102),fake(6),'map.view'),(fake(102),fake(4),'infraestrutura_access'),(fake(102),fake(7),'infraestrutura_access'),(fake(102),fake(8),'infraestrutura_access'),(fake(102),fake(9),'infraestrutura_access');
insert into commissions(id,org_id,slug,nome) values(fake(103),fake(102),'infraestrutura-e-seguranca-do-trabalho','Infraestrutura e Segurança do Trabalho'),(fake(104),fake(102),'infraestrutura','Infraestrutura');
insert into commission_people(id,org_id,user_id,display_name) select fake(300+i),fake(102),fake(i),'Voluntário '||i from generate_series(1,12) i;
insert into commission_responsibles(org_id,commission_id,person_id,user_id) values(fake(102),fake(103),fake(302),fake(2)),(fake(102),fake(104),fake(310),fake(10));
insert into map_projects(id,org_id,name,active_version,reference_revision,coordinate_system,reference_width,reference_height)
 values('0538d132-34dd-4347-a33c-526edac7339c',fake(102),'Parque de ensaio',6,'2026.4','LOCAL_NORMALIZED',120,90.545455),(fake(204),fake(202),'Outro parque',1,'1','LOCAL_NORMALIZED',80,80);
insert into commercial_exhibitors values(fake(801),fake(102),'Operação de ensaio',null),(fake(802),fake(102),'Operação de retorno',null);
insert into map_entities(id,project_id,public_identifier,name,classification,is_sellable,metadata)
select fake(400+i),'0538d132-34dd-4347-a33c-526edac7339c', 'TESTE-'||i,'Ponto '||i,'FOOD_POINT',true,'{}'::jsonb from generate_series(1,55) i;
insert into commercial_lots(id,project_id,entity_id,public_identifier,commercial_unit)
select fake(500+i),'0538d132-34dd-4347-a33c-526edac7339c',fake(400+i),'TESTE-'||i,'FOOD_POINT' from generate_series(1,55) i;
insert into gastro_private.points
select id,project_id,entity_id,public_identifier,'Banca '||public_identifier,null,null,null,null,'Âncora da estrutura',fake(801),current_date-1 from commercial_lots;
