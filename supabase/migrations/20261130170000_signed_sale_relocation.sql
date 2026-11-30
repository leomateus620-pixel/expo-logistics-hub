-- A removed item retains its signed document. Resolve unbound legacy files only
-- when this was the sole sale in force when the document was registered.
CREATE FUNCTION public.contract_sale_at_upload(p_document public.lot_contracts)
RETURNS uuid LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN count(*)=1 THEN (array_agg(s.id))[1] END
  FROM public.lot_sales s WHERE s.lot_id=p_document.lot_id AND s.created_at<=p_document.created_at
    AND coalesce(s.reverted_at, (SELECT min(i.cancelled_at) FROM public.lot_sale_order_items i
      WHERE i.sale_id=s.id AND i.lot_id=s.lot_id AND i.contract_state='CANCELLED'), 'infinity'::timestamptz)>=p_document.created_at;
$$;
REVOKE ALL ON FUNCTION public.contract_sale_at_upload(public.lot_contracts) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.retain_removed_item_contracts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.lot_contracts c SET sale_id=OLD.sale_id, is_active=false, updated_at=now()
  WHERE c.scope='LOT' AND c.lot_id=OLD.lot_id AND c.is_active AND OLD.sale_id IS NOT NULL
    AND coalesce(c.sale_id,public.contract_sale_at_upload(c))=OLD.sale_id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.retain_removed_item_contracts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER retain_removed_item_contracts BEFORE UPDATE OF contract_state ON public.lot_sale_order_items
FOR EACH ROW WHEN (NEW.contract_state='CANCELLED' AND OLD.contract_state<>'CANCELLED')
EXECUTE FUNCTION public.retain_removed_item_contracts();

-- A database migration runs as a database role, without a human auth.uid().
ALTER TABLE public.lot_status_history ADD COLUMN migration_version text,
  ALTER COLUMN changed_by DROP NOT NULL,
  ADD CONSTRAINT lot_status_history_actor_or_migration CHECK (
    changed_by IS NOT NULL OR migration_version IS NOT NULL AND migration_version ~ '^[0-9]{14}$');
CREATE POLICY lot_status_user_attribution ON public.lot_status_history AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (changed_by IS NOT NULL AND migration_version IS NULL);

CREATE FUNCTION public._relocate_signed_sale_modules(p_order_id uuid, p_replacements jsonb,
  p_expected_updated_at timestamptz, p_reason text, p_migration_version text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  actor uuid := auth.uid(); org uuid; ord public.lot_sale_orders%ROWTYPE;
  src public.lot_sale_order_items%ROWTYPE; dst public.commercial_lots%ROWTYPE;
  provenance public.lot_sales%ROWTYPE; new_sale uuid; pair record;
  origins uuid[]; destinations uuid[]; removed uuid[] := '{}'; revision uuid;
  before_state jsonb; after_state jsonb; area_delta numeric := 0;
BEGIN
  SELECT * INTO STRICT ord FROM public.lot_sale_orders WHERE id=p_order_id FOR UPDATE;
  SELECT org_id INTO STRICT org FROM public.map_projects WHERE id=ord.project_id;
  IF p_migration_version IS NULL AND (actor IS NULL OR public.map_has_explicit_capability(org,'map.manage_sales') IS NOT TRUE) THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  IF ord.status<>'CONFIRMED' OR p_expected_updated_at IS DISTINCT FROM ord.updated_at THEN
    RAISE EXCEPTION 'ORDER_CHANGED'; END IF;
  IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  SELECT array_agg(x.item_id),array_agg(x.lot_id) INTO origins,destinations
    FROM jsonb_to_recordset(p_replacements) x(item_id uuid,lot_id uuid);
  IF origins IS NULL OR (SELECT count(DISTINCT id) FROM unnest(origins) id)<>cardinality(origins)
    OR (SELECT count(DISTINCT id) FROM unnest(destinations) id)<>cardinality(origins)
    THEN RAISE EXCEPTION 'INVALID_REPLACEMENTS'; END IF;
  PERFORM 1 FROM public.commercial_lots WHERE id=ANY(destinations) OR id IN
    (SELECT lot_id FROM public.lot_sale_order_items WHERE order_id=p_order_id AND id=ANY(origins))
    ORDER BY id FOR UPDATE;
  SELECT jsonb_build_object('lots',array_agg(public_identifier ORDER BY public_identifier),
    'negotiated_total',ord.negotiated_total,'installment_count',ord.installment_count) INTO before_state
    FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state<>'CANCELLED';
  IF EXISTS (SELECT FROM public.lot_sale_order_items i JOIN public.commercial_lots l ON l.id=i.lot_id
    WHERE i.order_id=p_order_id AND i.contract_state<>'CANCELLED' AND
    (l.commercial_package_role IS NOT NULL OR i.lot_id=ANY(destinations))) THEN RAISE EXCEPTION 'INVALID_REPLACEMENTS'; END IF;
  FOR pair IN SELECT * FROM jsonb_to_recordset(p_replacements) x(item_id uuid,lot_id uuid) LOOP
    SELECT * INTO src FROM public.lot_sale_order_items WHERE id=pair.item_id AND order_id=p_order_id FOR UPDATE;
    IF NOT FOUND OR src.contract_state<>'SIGNED' OR src.commercial_unit<>'SQUARE_METER' THEN
      RAISE EXCEPTION 'ITEM_NOT_ACTIVE'; END IF;
    SELECT * INTO dst FROM public.commercial_lots WHERE id=pair.lot_id;
    IF NOT FOUND OR dst.project_id<>ord.project_id OR dst.archived_at IS NOT NULL OR dst.status<>'AVAILABLE'
      OR dst.commercial_unit<>'SQUARE_METER' OR dst.commercial_package_role IS NOT NULL
      OR NOT EXISTS (SELECT FROM public.commercial_sale_eligibility WHERE lot_id=dst.id AND is_sellable)
      OR NOT EXISTS (SELECT FROM public.map_entities WHERE id=dst.entity_id AND NOT is_archived)
      THEN RAISE EXCEPTION 'LOT_NOT_AVAILABLE'; END IF;
    IF (public.commercial_sale_revision_scope(src.lot_id)=public.commercial_sale_revision_scope(dst.id)) IS NOT TRUE
      THEN RAISE EXCEPTION 'LOT_OUTSIDE_ORDER_SCOPE'; END IF;
    SELECT * INTO provenance FROM public.lot_sales WHERE id=src.sale_id AND lot_id=src.lot_id AND status='CONFIRMED' FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT FROM public.commercial_lots WHERE id=src.lot_id AND status='SOLD')
      OR EXISTS (SELECT FROM public.lot_sales WHERE lot_id=src.lot_id AND id<>src.sale_id AND status IN ('OPEN','CONFIRMED'))
      THEN RAISE EXCEPTION 'ORDER_CHANGED'; END IF;

    UPDATE public.lot_sale_order_items SET contract_state='CANCELLED',cancelled_at=now(),cancelled_by=actor WHERE id=src.id;
    UPDATE public.lot_sales SET status='REVERTED',reverted_at=now(),reverted_by=actor WHERE id=src.sale_id;
    UPDATE public.lot_contract_lots cl SET removed_at=now() FROM public.lot_contracts c
      WHERE c.id=cl.contract_id AND c.order_id=p_order_id AND cl.lot_id=src.lot_id AND cl.removed_at IS NULL;
    INSERT INTO public.lot_sales(lot_id,buyer_name,buyer_trade_name,document_number,negotiated_value,sale_date,
      salesperson_user_id,salesperson_name,payment_status,internal_notes,status)
    VALUES(dst.id,provenance.buyer_name,provenance.buyer_trade_name,provenance.document_number,provenance.negotiated_value,
      provenance.sale_date,provenance.salesperson_user_id,provenance.salesperson_name,provenance.payment_status,
      provenance.internal_notes,'CONFIRMED') RETURNING id INTO new_sale;
    INSERT INTO public.lot_sale_order_items(order_id,lot_id,public_identifier,official_area_snapshot,price_per_sqm_snapshot,
      pricing_rule_id,pricing_rule_label,pricing_stage,item_total,original_status,sale_id,contract_state,signed_at,signed_by,commercial_unit)
    VALUES(ord.id,dst.id,dst.public_identifier,dst.official_area_sqm,round(src.item_total/dst.official_area_sqm,2),
      src.pricing_rule_id,src.pricing_rule_label,src.pricing_stage,src.item_total,'AVAILABLE',new_sale,'SIGNED',src.signed_at,src.signed_by,dst.commercial_unit);
    UPDATE public.commercial_lots SET status='AVAILABLE',updated_at=now(),updated_by=actor WHERE id=src.lot_id;
    UPDATE public.commercial_lots SET status='SOLD',updated_at=now(),updated_by=actor WHERE id=dst.id;
    INSERT INTO public.lot_status_history(lot_id,previous_status,new_status,reason,changed_by,migration_version)
      VALUES(src.lot_id,'SOLD','AVAILABLE',p_reason,actor,p_migration_version),(dst.id,'AVAILABLE','SOLD',p_reason,actor,p_migration_version);
    INSERT INTO public.map_activity_logs(org_id,project_id,entity_id,lot_id,action,after_state,reason,actor_user_id)
      SELECT org,ord.project_id,l.entity_id,l.id,CASE WHEN l.id=dst.id THEN 'LOT_SALE_ITEM_ADDED' ELSE 'LOT_SALE_ITEM_REMOVED' END,
        jsonb_build_object('sale_order_id',ord.id,'status',l.status),p_reason,actor FROM public.commercial_lots l WHERE l.id IN(src.lot_id,dst.id);
    IF EXISTS (SELECT FROM public.lot_contracts WHERE lot_id=src.lot_id AND scope='LOT' AND is_active)
      THEN RAISE EXCEPTION 'LOT_CONTRACT_ORIGIN_UNCERTAIN'; END IF;
    area_delta := area_delta + dst.official_area_sqm - src.official_area_snapshot;
    removed := array_append(removed,src.lot_id);
  END LOOP;
  UPDATE public.lot_sale_orders SET official_area_total=official_area_total+area_delta,updated_at=clock_timestamp() WHERE id=ord.id;
  SELECT before_state || jsonb_build_object('lots',array_agg(public_identifier ORDER BY public_identifier),
    'replacements',p_replacements,'migration_version',p_migration_version) INTO after_state FROM public.lot_sale_order_items WHERE order_id=ord.id AND contract_state<>'CANCELLED';
  INSERT INTO public.lot_sale_order_revisions(order_id,added_lot_ids,removed_lot_ids,before_state,after_state,reason,actor_user_id)
    VALUES(ord.id,destinations,removed,before_state,after_state,p_reason,actor) RETURNING id INTO revision;
  RETURN revision;
END $$;
REVOKE ALL ON FUNCTION public._relocate_signed_sale_modules(uuid,jsonb,timestamptz,text,text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.revise_sale_order_items(p_order_id uuid,p_replacements jsonb,p_expected_updated_at timestamptz,p_reason text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public._relocate_signed_sale_modules(p_order_id,p_replacements,p_expected_updated_at,p_reason,NULL);
$$;
REVOKE ALL ON FUNCTION public.revise_sale_order_items(uuid,jsonb,timestamptz,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revise_sale_order_items(uuid,jsonb,timestamptz,text) TO authenticated;

-- Whole-order cancellation checks the exact set shown to the operator.
CREATE FUNCTION public.cancel_sale_order_items(p_order_id uuid,p_item_ids uuid[],p_reason text,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE ord public.lot_sale_orders%ROWTYPE;
BEGIN
  SELECT * INTO STRICT ord FROM public.lot_sale_orders WHERE id=p_order_id FOR UPDATE;
  IF auth.uid() IS NULL OR public.map_has_explicit_capability((SELECT org_id FROM public.map_projects WHERE id=ord.project_id),
    'map.manage_sales') IS NOT TRUE THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  IF ord.updated_at IS DISTINCT FROM p_expected_updated_at OR ord.status<>'CONFIRMED' OR
    ARRAY(SELECT id FROM public.lot_sale_order_items WHERE order_id=ord.id AND contract_state<>'CANCELLED' ORDER BY id)
    IS DISTINCT FROM ARRAY(SELECT id FROM unnest(p_item_ids) id ORDER BY id) THEN RAISE EXCEPTION 'ORDER_CHANGED'; END IF;
  IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  RETURN public.cancel_sale_order_items(p_order_id,p_item_ids,p_reason);
END $$;
REVOKE ALL ON FUNCTION public.cancel_sale_order_items(uuid,uuid[],text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_sale_order_items(uuid,uuid[],text,timestamptz) TO authenticated;

CREATE FUNCTION public.archive_sale_contract(p_order_id uuid,p_contract_id uuid,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE doc public.lot_contracts%ROWTYPE; org uuid; project uuid; origin uuid;
BEGIN
  SELECT o.project_id,p.org_id INTO STRICT project,org FROM public.lot_sale_orders o JOIN public.map_projects p ON p.id=o.project_id
    WHERE o.id=p_order_id FOR UPDATE OF o;
  IF auth.uid() IS NULL OR public.map_has_explicit_capability(org,'map.manage_contracts') IS NOT TRUE THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  SELECT * INTO STRICT doc FROM public.lot_contracts WHERE id=p_contract_id FOR UPDATE;
  IF doc.scope='LOT' THEN
    SELECT i.sale_id INTO STRICT origin FROM public.lot_sale_order_items i JOIN public.lot_sales s ON s.id=i.sale_id
      WHERE i.order_id=p_order_id AND i.lot_id=doc.lot_id AND
        coalesce(doc.sale_id,public.contract_sale_at_upload(doc))=s.id;
  ELSIF doc.scope<>'ORDER_ITEMS' OR doc.order_id IS DISTINCT FROM p_order_id THEN RAISE EXCEPTION 'CONTRACT_NOT_FOUND'; END IF;
  IF doc.active_version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'CONTRACT_CHANGED'; END IF;
  IF NOT doc.is_active THEN RETURN; END IF;
  UPDATE public.lot_contracts SET is_active=false,sale_id=coalesce(sale_id,origin),updated_at=now() WHERE id=doc.id;
  UPDATE public.lot_contract_lots SET removed_at=now() WHERE contract_id=doc.id AND removed_at IS NULL;
  INSERT INTO public.map_activity_logs(org_id,project_id,lot_id,action,before_state,after_state,reason,actor_user_id)
  VALUES(org,project,doc.lot_id,'CONTRACT_METADATA_UPDATED',jsonb_build_object('is_active',true),
    jsonb_build_object('order_id',p_order_id,'contract_id',doc.id,'is_active',false),'Anexo arquivado',auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.archive_sale_contract(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.archive_sale_contract(uuid,uuid,integer) TO authenticated;

-- Extend the installed projection without replacing package-specific coverage.
DO $$
DECLARE definition text := pg_get_functiondef('public.get_commercial_sale_order_detail(uuid,uuid)'::regprocedure);
  header_fragment text := '''createdAt'',o.created_at,''status'',o.status';
  contract_fragment text := '''saleId'',c.sale_id,''orderId'',c.order_id';
BEGIN
  IF cardinality(string_to_array(definition,header_fragment))<>2 OR cardinality(string_to_array(definition,contract_fragment))<>2
    THEN RAISE EXCEPTION 'SALE_DETAIL_DEFINITION_CHANGED'; END IF;
  EXECUTE replace(replace(definition,header_fragment,header_fragment||',''updatedAt'',o.updated_at'),
    contract_fragment,contract_fragment||',''isActive'',c.is_active');
END $$;

-- Keep the existing financial-edit flow signed for a fully signed order, even
-- when the final original module is removed in that revision.
DO $$
DECLARE definition text := pg_get_functiondef('public._revise_sale_order_items_core(uuid,uuid[],uuid[],numeric,numeric,numeric,integer,text,timestamptz,uuid)'::regprocedure);
  fragment text := 'ELSIF v_has_food AND NOT EXISTS';
BEGIN
  IF cardinality(string_to_array(definition,fragment))<>2 THEN RAISE EXCEPTION 'REVISION_DEFINITION_CHANGED'; END IF;
  EXECUTE replace(definition,fragment,'ELSIF (v_has_food OR NOT EXISTS (SELECT FROM public.lot_sale_order_items
    WHERE order_id=p_order_id AND contract_state NOT IN (''SIGNED'',''CANCELLED''))) AND NOT EXISTS');
END $$;
