-- Verificação por leitura no SQL administrativo do projeto.
-- Requer permissão de leitura no journal Drizzle e no esquema privado.
-- Cada bloco é independente. Não cria sessões, não ativa a entrada e não grava dados.

-- Um registro por arquivo e uma assinatura correspondente na ordem do journal.
with esperado(arquivo,instante,assinatura) as (values
  ('0060_verify_public_map_directory',1797968914484::bigint,'51364878bafbd95f3bff8f35c2d9f8f637158a7ba399d698f64f69bbad0a2514'),
  ('0061_infra_context',1798002372411::bigint,'90546e41af11f1b9793546ef0e9f6c5c96a943ea499e2f54cf16b27a2759f647'),
  ('0062_infra_service',1798002372412::bigint,'20f51eab74452a986dfe1719a86bbbb80590b85ce14977ba80ac9cb1f2e64ca1'),
  ('0063_infra_works',1798002372413::bigint,'b772b08653aea38a5ecb88efd447a68222e5426462e2b081146896fa81bd2f40'),
  ('0064_infra_inventory',1798002372414::bigint,'864a3bf69038f29cbca6bb2e7bbae6381605bbdaa9b5cb24b66b0cf1f665b209'),
  ('0065_infra_networks',1798002372415::bigint,'592d72edbf1935f5faf4daf1534e7e3acde8403bd68ba2a24dfe787028d0adc0'),
  ('0066_infra_documents',1798002372416::bigint,'1edd9657cd5a5b0f3575bf919218a4234fa8b55e3cf73542ff9ae74a4aa681dc'),
  ('0067_infra_park',1798002372417::bigint,'b099ca8e54270e9a45f2b61d8984d09e92129862500ba6b34dc8639d33e42e4e'),
  ('0068_infra_reports',1798002372418::bigint,'f1ae77fc943e1c5c576a650a95b712764562c874d14ec9395b0d51e7d7f11503'),
  ('0069_infra_gateway',1798002372419::bigint,'46ebcfbfce6e0937a65da20f14639c520e578f2c6893f2523341a327db801fb7'),
  ('0070_infra_verify',1798002372420::bigint,'b99ae0985de898075008c5882fbd6e60b3ce903390eed7038af116f527628160'),
  ('0071_verify_infra_2028',1798046859053,'2e3fd90b9eb641d7e98343001e3928794e07c67665b8bc91682469545bb6e005'),
  ('0072_infra_field_roster',1798246499570,'e94f118d82988748bf63355ce6fb0b4a80e4e0ee118f134cb78f6a57434183f1'),
  ('0073_infra_network_sheets',1798246499571,'eb7d302d348f6d59af07e1e6901ea2a55c964574213d06c05b1f4c65ae57c5c6'),
  ('0074_infra_admin_rights',1798249234000,'6609631fb00cf6ef2b1e842175d011bbcbaeca4d65bd71ed0080719e8a66279a'),
  ('0075_verify_infra_access',1798249909826,'b76fa74c83cd68446c87e43ff502d7b556b0f07ad9cc2bf9f287214641daca7f'),
  ('0076_infra_work_checklist',1798252670576,'0ec5d00a71dea740324c832b150fa7c5a4cd286b5b1cff7ca5d40803bcd638a0')
), registro as (
  select e.arquivo, e.instante, count(m.id) as aparicoes,
    count(m.id) filter (where m.hash=e.assinatura and m.created_at=e.instante) as corresponde,
    min(m.id) as id
  from esperado e left join drizzle.__drizzle_migrations m
    on m.created_at=e.instante or m.hash=e.assinatura
  group by e.arquivo, e.instante
)
select arquivo, id, aparicoes=1 and corresponde=1 and
  id > coalesce(lag(id) over (order by instante),-1) as conferido
from registro order by instante;

-- RLS nas relações privadas. As três colunas direct_* devem ser zero.
-- As quatro funções do gateway devem ter escopos e permissões compatíveis.
with clients as (select name from unnest(array['anon','authenticated','service_role']) as g(name)),
tab as (select c.oid,relname,relrowsecurity from pg_class c where c.relnamespace='infra'::regnamespace and c.relkind in ('r','p')),
routines as (select oid from pg_proc where pronamespace='infra'::regnamespace),
rpcs as (select p.oid,p.proname,p.prosecdef,'search_path=""'=any(p.proconfig) as fixed from pg_proc p where p.pronamespace='public'::regnamespace and p.proname~'^infra_')
select (select count(*) from tab) as tables,
  (select count(*) from tab where not relrowsecurity) as no_rls,
  (select count(*) from routines) as private_routines,
  (select count(*) from pg_constraint where connamespace='infra'::regnamespace and contype='f' and cardinality(conkey)>=2) as composite_fk,
  (select count(*) from clients c where has_schema_privilege(c.name,'infra','USAGE,CREATE')) as direct_schema,
  (select count(*) from tab cross join clients c where has_table_privilege(c.name,tab.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(c.name,tab.oid,'SELECT,INSERT,UPDATE,REFERENCES')) as direct_tables,
  (select count(*) from clients c cross join routines r where has_function_privilege(c.name,r.oid,'EXECUTE')) as direct_functions,
  (select count(*) from rpcs) as gateways,
  (select count(*) from rpcs where prosecdef and fixed is true and has_function_privilege('anon',oid,'EXECUTE')=(proname='infra_public') and has_function_privilege('authenticated',oid,'EXECUTE')=(proname<>'infra_public') and not has_function_privilege('service_role',oid,'EXECUTE')) as safe_gateways;

-- Ensaio de abertura pública informativa. A instalação inicial mantém intake falso.
-- Na primeira carga da planta, conferir também os dois totais e uma única auditoria.
select c.edition,c.enabled,c.intake,p.active_version as map_version,p.reference_revision as reference,p.coordinate_system as projection,not p.is_archived as park_active,c.org_id=p.org_id as same_org,
 infra.plan_2026_4_ready() as plan_ready,
  (select count(*) from infra.plan_elements) as elements,
  (select count(*) from infra.plan_segments) as segments,
  (select count(*) from infra.audit_events where operation='plan_2026_4') as audits,
 (select count(*) from infra.requests) as tickets,
  (select count(*) from infra.works) as works,
  (select count(*) from infra.grants) as grants,
 (select count(*) from infra.outbox) as notices,
  (select count(*) from infra.files) as files,
 public.infra_public('info',null,null,'{}'::jsonb)->'open' as accepts from infra.contexts c join public.map_projects p on p.id=c.project_id and p.org_id=c.org_id where p.id='0538d132-34dd-4347-a33c-526edac7339c';

-- Após 0073 e a carga privada: verificar a projeção dos cards no parque real.
-- Uma migração aplicada, por si só, não garante que o desenho está disponível.
-- Retorna apenas cobertura, sem nomes ou coordenadas.
with sheets as materialized (
  select v.network,v.drawing,p.reference_revision,
    infra.network_sheet(c.id,jsonb_build_object('network',v.network,'drawing',v.drawing)) as sheet
  from infra.contexts c join public.map_projects p on p.id=c.project_id and p.org_id=c.org_id
  cross join (values ('water','A0'),('water','A2'),('power','A0')) v(network,drawing)
  where c.enabled and c.edition=2028 and p.id='0538d132-34dd-4347-a33c-526edac7339c'
)
select network,drawing,(sheet->>'reference')=reference_revision as compatible,
  jsonb_array_length(sheet->'points') as points,jsonb_array_length(sheet->'routes') as water_routes,
  jsonb_array_length(sheet->'frame') as outlines from sheets order by network,drawing;

-- Conferência agregada da composição da comissão, sem retornar nomes.
select c.edition, count(r.id) as members, count(r.id) filter (where r.leadership) as leads
from infra.contexts c left join lateral infra.commission_roster(c.id) r on true
where c.enabled and c.edition=2028 and c.project_id='0538d132-34dd-4347-a33c-526edac7339c'
group by c.id,c.edition;

-- Igualdade de identificadores, entidades e estruturas sem expor o operador.
-- A contagem pode variar. A diferença esperada é zero.
with scope as materialized (select id,project_id from infra.contexts where edition=2028 and project_id='0538d132-34dd-4347-a33c-526edac7339c'::uuid),
original as materialized (select p.id,p.entity_id,p.structure_id from scope s join gastro_private.points p on s.project_id=p.project_id),
current_points as materialized (select f.id,f.entity_id,f.structure_id,f.anchor,f.position_xz is not null as anchored from scope s cross join lateral infra.food_sites(s.id) f)
select (select count(*) from original) as source_count, count(*) as received, count(distinct id) as unique_ids,count(distinct structure_id) as structures,count(*) filter(where anchor='marker') as markers,count(*) filter(where anchor='structure') as grouped,count(*) filter(where anchor='unlocated') as unlocated,
  (select count(*) from ((select id,entity_id,structure_id from original except all select id,entity_id,structure_id from current_points) union all (select id,entity_id,structure_id from current_points except all select id,entity_id,structure_id from original)) as diff) as differences from current_points;

-- O administrador ativo deve receber as 14 permissões no seu próprio contexto.
with effective as (
  select c.id, m.role::text as role, infra.rights(c.id, m.user_id) as rights
  from infra.contexts c
  join public.map_projects p on p.id=c.project_id and p.org_id=c.org_id and not p.is_archived
  join public.org_members m on m.org_id=c.org_id and m.is_active
  where c.enabled
)
select count(*) filter(where role='admin') as admins,
  count(*) filter(where role='admin' and not (rights @> array['grant','central','coord','view','field','stock','adjust','technical','safety','cost','office','issue','templates','audit'])) as missing,
  count(*) filter(where role<>'admin' and 'grant'=any(rights)) as unexpected_grant
from effective;

-- A consulta deve retornar zero desvios. Uma obra reaberta pode ter 100% até a revisão.
with etapas as (
  select w.context_id,w.id,w.state,w.progress,count(m.id) as total,count(m.completed_on) as concluidas,
    count(*) filter (where (m.completed_on is null) <> (m.completed_by is null)) as sem_autoria
  from infra.works w left join infra.milestones m on m.context_id=w.context_id and m.work_id=w.id
  where w.method='checklist'
  group by w.context_id,w.id
)
select count(*) filter (where total=0 or progress is distinct from round(100.0*concluidas/nullif(total,0),3)
  or (state='done' and concluidas<>total) or sem_autoria>0) as desvios
from etapas;
