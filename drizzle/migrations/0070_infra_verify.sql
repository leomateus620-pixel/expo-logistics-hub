-- Read-only checkpoint for 0061..0069. No tenant data, sample writes or ledger edits.
-- A mismatch stops this migration so the owner can correct the installation.
do $verify$
declare dep record; obj text; bad text; principal name; proc oid;
begin
 if to_regnamespace('infra') is null then raise exception 'Infraestrutura sem esquema privado.'; end if;

 -- External, read-only dependencies. Numeric scale is defined by the source.
 -- Each entry lists only the columns consumed by an operational projection.
 for dep in
  select source,expected,column_name from (values
   ('auth.users','uuid','id'),
   ('public.organizations','uuid','id'),
   ('public.org_members','uuid','org_id user_id'),
   ('public.org_members','role','role'),
   ('public.org_members','bool','is_active'),
   ('public.org_members','text','nome_exibicao'),
   ('public.user_capabilities','uuid','org_id user_id'),
   ('public.user_capabilities','text','capability'),
   ('public.commissions','uuid','id org_id'),
   ('public.commissions','text','slug'),
   ('public.commissions','bool','is_active'),
   ('public.commission_people','uuid','id org_id user_id'),
   ('public.commission_people','text','display_name'),
   ('public.commission_responsibles','uuid','org_id commission_id person_id'),
   ('public.commission_responsibles','bool','active'),
   ('public.commission_responsibles','text','relationship_role'),
   ('public.map_projects','uuid','id org_id'),
   ('public.map_projects','int4','active_version'),
   ('public.map_projects','text','reference_revision coordinate_system'),
   ('public.map_projects','numeric','reference_width reference_height'),
   ('public.map_projects','bool','is_archived'),
   ('public.map_calibrations','uuid','id project_id'),
   ('public.map_calibrations','text','status'),
   ('public.map_calibrations','int4','version'),
   ('public.map_calibrations','jsonb','point_a point_b'),
   ('public.map_calibrations','numeric','map_units_per_meter known_distance_meters image_offset_x image_offset_y image_scale_x image_scale_y image_rotation_degrees'),
   ('public.map_calibrations','timestamptz','created_at'),
   ('public.map_segments','uuid','id project_id'),
   ('public.map_segments','text','slug'),
   ('public.map_segments','bool','is_active'),
   ('public.map_entities','uuid','id project_id layer_id parent_entity_id segment_id'),
   ('public.map_entities','text','public_identifier name classification verification_status'),
   ('public.map_entities','jsonb','metadata'),
   ('public.map_entities','bool','is_sellable is_archived'),
   ('public.map_entity_geometries','uuid','id project_id entity_id'),
   ('public.map_entity_geometries','int4','version calibration_version'),
   ('public.map_entity_geometries','jsonb','geometry'),
   ('public.map_entity_geometries','numeric','rotation elevation extrusion_height'),
   ('public.map_entity_geometries','bool','is_current'),
   ('public.commercial_lots','uuid','id project_id entity_id commercial_package_principal_lot_id cession_id'),
   ('public.commercial_lots','text','public_identifier block lot_number display_name commercial_unit'),
   ('public.commercial_lots','numeric','official_area_sqm frontage_meters depth_meters'),
   ('public.commercial_lots','bool','is_covered'),
   ('public.commercial_lots','timestamptz','archived_at'),
   ('public.map_lot_lineage','uuid','source_lot_id target_lot_id'),
   ('public.lot_sales','uuid','id lot_id'),
   ('public.lot_sales','text','status'),
   ('public.lot_sales','timestamptz','reverted_at'),
   ('public.lot_sale_order_items','uuid','id order_id lot_id sale_id'),
   ('public.lot_sale_order_items','text','contract_state'),
   ('public.lot_sale_order_items','timestamptz','created_at cancelled_at'),
   ('public.lot_sale_orders','uuid','id project_id exhibitor_id'),
   ('public.lot_sale_orders','text','status'),
   ('public.lot_sale_orders','timestamptz','reverted_at'),
   ('public.commercial_space_cessions','uuid','id project_id exhibitor_id'),
   ('public.commercial_exhibitors','uuid','id org_id'),
   ('public.commercial_exhibitors','text','name trade_name'),
   ('public.gastro_operator_links','uuid','id project_id lot_id supplier_id'),
   ('public.gastro_operator_links','date','starts_on ends_on'),
   ('gastro_private.points','uuid','id project_id entity_id structure_id commercial_operator_id'),
   ('gastro_private.points','text','public_identifier name structure_code structure_name physical_reference precision'),
   ('gastro_private.points','date','contracted_on')
  ) as contracts(source,expected,fields)
  cross join lateral unnest(string_to_array(fields,' ')) as f(column_name)
 loop
  if not exists (
   select from pg_attribute a join pg_type t on t.oid=a.atttypid
   where a.attrelid=to_regclass(dep.source) and a.attname=dep.column_name and not a.attisdropped
    and case when dep.expected='role' then t.typname='text' or t.oid=to_regtype('public.org_role')
      else t.typname=dep.expected and t.typnamespace='pg_catalog'::regnamespace end
  ) then
   raise exception 'Contrato externo divergente em %.% (esperado %).',dep.source,dep.column_name,dep.expected;
  end if;
 end loop;
 if not exists(select from pg_proc where oid=to_regprocedure('auth.uid()') and prorettype='uuid'::regtype)
    or not exists(select from pg_proc where oid=to_regprocedure('public.fenasoja_session_status()') and prorettype='jsonb'::regtype)
 then raise exception 'Dependência de identidade ou sessão indisponível.'; end if;
 if exists(select from pg_class where oid=to_regclass('gastro_private.points') and relkind='v'
    and not coalesce('security_invoker=true'=any(reloptions),false)) then
  raise exception 'Revise a segurança da projeção de pontos da Gastronomia.';
 end if;

 -- Explicit domain anchors catch partial installation even when a PL/pgSQL
 -- branch is compiled for the first time only after activation.
 foreach obj in array array[
   'contexts','grants','commands','audit_events','settings_versions','templates','teams','shifts','team_members',
   'brief_photos','budget_lines','control_points','cost_centers','disciplines','edition_carries','entry_reviews',
   'file_comments','import_metrics','item_catalog','letter_attachments','load_drafts','load_events','load_invitations',
   'load_reviews','loan_notes','node_events','notice_events','plan_elements','plan_segments','provider_history',
   'quote_choices','rate_limits','remedies','requisitions','supplier_events','surveys','work_events','work_requests','work_suppliers',
   'locations','requests','contacts','queue_entries','visits','request_events','outbox','deliveries','invites','link_sessions',
   'works','milestones','paint_sections','progress_entries','budget_versions','commitments','cost_entries','cost_allocations',
   'suppliers','quotes','quote_items','quotation_briefs','depots','items','assets','asset_registry','stock_counts','orders',
   'order_items','receipts','purchase_returns','stock_lots','loans','loan_items','reservations','stock_movements',
   'stock_positions','movement_parts','loan_returns','loan_acceptances','service_points','load_declarations','load_items',
   'field_checks','power_entries','meter_assignments','park_readings','mounts','network_nodes','network_edges',
   'hydraulic_tests','licenses','files','blobs','drafts','provider_refs','requirement_sets','requirements',
   'document_requests','submissions','reviews','inspections','letters','letter_versions','letter_events','letter_issues',
   'map_features','geometry_versions','map_vertices','interferences','lot_notices','import_batches','import_scopes','import_rows'
 ] loop
  if not exists(select from pg_class where relnamespace='infra'::regnamespace and relname=obj and relkind in ('r','p')) then
   raise exception 'Tabela operacional ausente em infra.%.',obj;
  end if;
 end loop;

 foreach obj in array array[
   'authorize(uuid,text)','session_ok()','rights(uuid,uuid)','start_command(uuid,text,text,uuid,jsonb)',
   'finish_command(uuid,text,text,uuid,jsonb,text)','open_request(uuid,jsonb,bytea)','advance(uuid,text,jsonb,uuid)',
   'service_read(uuid,text,jsonb,text[])','work_command(uuid,text,jsonb)','work_read(uuid,text,jsonb,text[])',
   'cost_command(uuid,text,jsonb)','stock_command(uuid,text,jsonb)','stock_read(uuid,text,jsonb,text[])',
   'stock_totals(uuid,jsonb)','network_command(uuid,text,jsonb)','network_read(uuid,text,jsonb,text[])',
   'submit_load(infra.invites,jsonb)','submit_document(infra.invites,jsonb)','document_command(uuid,text,jsonb)',
   'document_read(uuid,text,jsonb,text[])','file_rights(uuid,text,jsonb,text[])','file_read(uuid,text,jsonb,text[])',
   'plan_2026_4_ready()','install_plan_2026_4(text)','atlas(uuid,text)','plan(uuid)','scene_links(uuid)','scene_items(uuid,jsonb,text[])','food_sites(uuid)',
   'lot_shapes(jsonb)','xz_clip(jsonb,numeric,numeric,numeric,numeric,numeric)','risk_data(uuid,uuid,uuid,numeric)',
   'geometry_command(uuid,text,jsonb)','park_context(uuid)','park_read(uuid,text,jsonb,text[])','service_metrics(uuid,jsonb,text[])',
   'import_command(uuid,text,jsonb)','history_totals(uuid,jsonb)','report(uuid,text,jsonb,text[])',
   'portfolio(uuid,jsonb,text[])','report_lines(uuid,jsonb,text[])'
 ] loop
  if to_regprocedure('infra.'||obj) is null then raise exception 'Função operacional ausente em infra.%.',obj; end if;
 end loop;

 foreach obj in array array[
   'infra_single_intake','infra_initial_connection','infra_contact_main','infra_queue_single','infra_visit_single',
   'infra_crew_single','infra_asset_current','infra_one_pending_count','infra_single_asset_position','infra_loan_delivery',
   'infra_meter_flow','infra_evidence_version','infra_official_number','infra_signed_once'
 ] loop
  if not exists(select from pg_index where indexrelid=to_regclass('infra.'||obj) and indisunique and indisvalid and indisready)
  then raise exception 'Índice de unicidade ausente ou indisponível em infra.%.',obj; end if;
 end loop;
 if exists(select from pg_constraint where connamespace='infra'::regnamespace and not convalidated) then
  raise exception 'Há restrições de integridade sem validação na Infraestrutura.';
 end if;
 select relname into bad from pg_class x where relnamespace='infra'::regnamespace and relkind in ('r','p')
   and not exists(select from pg_index i where i.indrelid=x.oid and i.indisprimary and i.indisvalid) limit 1;
 if found then raise exception 'Tabela sem identidade primária em infra.%.',bad; end if;
 -- A reference to an edition-scoped row must include the target context.
 select con.conname into bad from pg_constraint con
 join pg_attribute attr on attr.attrelid=con.confrelid and attr.attname='context_id' and not attr.attisdropped
 where con.connamespace='infra'::regnamespace and con.contype='f' and
   (not attr.attnum=any(con.confkey) or cardinality(con.confkey)<2) limit 1;
 if found then raise exception 'Referência sem escopo de edição em %.',bad; end if;
 select attr.attname into bad from pg_attribute attr
 where attr.attrelid='infra.files'::regclass and not attr.attisdropped
   and right(attr.attname,3)='_id' and attr.attname<>'context_id'
   and not exists(select from pg_constraint con where con.conrelid=attr.attrelid and con.contype='f'
    and attr.attnum=any(con.conkey) and cardinality(con.conkey)>=2) limit 1;
 if found then raise exception 'Arquivo com vínculo sem integridade em infra.files.%.',bad; end if;

 -- An empty deployment awaits its private data package. An incomplete or
 -- modified deployment must fail, even after previous successful migrations.
 perform infra.plan_2026_4_ready();

 -- Four and only four security-definer gateways. No direct SQL privileges.
 if (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname ~ '^infra_')<>4 then
  raise exception 'Revise o conjunto de funções públicas da Infraestrutura.';
 end if;
 foreach obj in array array['infra_context(uuid)','infra_command(uuid,text,uuid,jsonb)',
   'infra_read(uuid,text,jsonb)','infra_public(text,text,uuid,jsonb)'] loop
  proc:=to_regprocedure('public.'||obj);
  if not exists(select from pg_proc where oid=proc and prorettype='jsonb'::regtype
   and prosecdef and 'search_path=""'=any(proconfig)
   and has_function_privilege('anon',oid,'EXECUTE')=(proname='infra_public')
   and has_function_privilege('authenticated',oid,'EXECUTE')=(proname<>'infra_public')
   and not has_function_privilege('service_role',oid,'EXECUTE')) then
   raise exception 'Assinatura ou autorização divergente em public.%.',obj;
  end if;
 end loop;
 select relname into bad from pg_class where relnamespace='infra'::regnamespace and relkind in ('r','p')
   and (not relrowsecurity or exists(select from pg_policy where polrelid=pg_class.oid)) limit 1;
 if found then raise exception 'RLS privada divergente em infra.%.',bad; end if;
 select proname into bad from pg_proc where pronamespace='infra'::regnamespace and
  (prosecdef or not coalesce('search_path=""'=any(proconfig),false)) limit 1;
 if found then raise exception 'Privilégio ou caminho de busca divergente em infra.%.',bad; end if;
 foreach principal in array array['anon','authenticated','service_role'] loop
  if has_schema_privilege(principal,'infra','USAGE,CREATE') then
   raise exception 'Acesso direto ao esquema privado por %.',principal;
  end if;
  select relname into bad from pg_class where relnamespace='infra'::regnamespace and case
    when relkind='S' then has_sequence_privilege(principal,oid,'USAGE,SELECT,UPDATE')
    when relkind in ('r','p','v','m') then
     has_table_privilege(principal,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or has_any_column_privilege(principal,oid,'SELECT,INSERT,UPDATE,REFERENCES')
    else false end limit 1;
  if found then raise exception 'Acesso direto a infra.% por %.',bad,principal; end if;
  select proname into bad from pg_proc where pronamespace='infra'::regnamespace
   and has_function_privilege(principal,oid,'EXECUTE') limit 1;
  if found then raise exception 'Execução direta de infra.% por %.',bad,principal; end if;
 end loop;
end $verify$;
