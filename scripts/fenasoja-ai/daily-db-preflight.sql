-- Read-only catalog inspection before 0050. Any row is a missing dependency.
WITH objects(table_name,fields,invoker) AS (VALUES
  ('org_members','user_id org_id is_active',true),
  ('cronograma_eventos','id org_id has_exact_date status start_date start_time title location lock_version created_by_user_id',true),
  ('cronograma_evento_comissoes','event_id org_id commission_id relation_role',true),
  ('cronograma_evento_logs','id event_id entity_type entity_id action created_at previous_value new_value',true),
  ('cronograma_evento_responsaveis','event_id org_id org_member_user_id responsible_type',true),
  ('cronograma_subevento_responsaveis','subevent_id org_id org_member_user_id responsible_type',true),
  ('cronograma_subeventos','id org_id parent_event_id status',true),
  ('commissions','id nome org_id is_active is_legacy',true),
  ('tasks','id org_id titulo due_em status cycle_year',true),
  ('map_projects','id org_id is_archived',false),
  ('map_entities','id project_id is_archived',false),
  ('commercial_lots','id entity_id project_id commercial_package_role commercial_package_principal_lot_id cession_id status archived_at',false),
  ('lot_sale_orders','id project_id reverted_at',false),
  ('commercial_signature_completions','order_id project_id cycle item_ids',false),
  ('lot_sale_order_items','id order_id lot_id sale_id contract_state signed_at',false),
  ('lot_negotiations','id lot_id created_at status',false),
  ('lot_contracts','id is_active scope lot_id sale_id order_id',false),
  ('lot_contract_lots','contract_id lot_id removed_at',false)
), fields AS (
  SELECT table_name,invoker,unnest(string_to_array(fields,' ')) AS field FROM objects
), routines(signature,invoker) AS (VALUES
  ('auth.uid()',true),('auth.jwt()',true),
  ('public.fenasoja_session_status()',true),('public.fenasoja_ai_scope(uuid)',true),
  ('public.is_org_member(uuid,uuid)',false),('fenasoja_ai_private.unit_ok(uuid,uuid)',true),
  ('public.cronograma_location_watcher(uuid,uuid)',true),
  ('public._commercial_analytics_access(uuid)',false),('public._commercial_signature_rows(uuid)',false),
  ('public.map_has_explicit_capability(uuid,text)',false)
)
SELECT f.table_name || '.' || f.field AS dependency FROM fields f
LEFT JOIN information_schema.columns c ON c.table_schema='public' AND c.table_name=f.table_name AND c.column_name=f.field
WHERE CASE WHEN c.column_name IS NULL THEN true
  ELSE f.invoker AND NOT has_column_privilege('authenticated','public.'||f.table_name,f.field,'SELECT') END
UNION ALL
SELECT signature FROM routines
WHERE to_regprocedure(signature) IS NULL OR (invoker AND NOT has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE'))
ORDER BY dependency;
