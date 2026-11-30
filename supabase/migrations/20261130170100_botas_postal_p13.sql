-- One existing confirmed order in Fenasoja 2028. Other installations have no matching order.
DO $relocate$
DECLARE
  target constant uuid := '9784d08a-4bdd-4a25-90b3-9b9fb740061c';
  pavilion constant uuid := 'e8e160bb-bed0-4c88-8dbd-cfb4db54c211';
  version constant text := '20261130170100';
  docs constant uuid[] := ARRAY['1b58b7da-a4fc-4709-8524-6eea5fd33c0b','608332f0-0816-4cef-a0c2-9b84a2a7cf4b']::uuid[];
  ord public.lot_sale_orders%ROWTYPE; pairs jsonb; prior_plan jsonb; prior_signatures jsonb; origins uuid[];
BEGIN
  SELECT * INTO ord FROM public.lot_sale_orders WHERE id=target FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF EXISTS (SELECT FROM public.lot_sale_order_revisions WHERE order_id=target AND after_state->>'migration_version'=version) THEN RETURN; END IF;
  IF upper(trim(coalesce(nullif(ord.buyer_trade_name,''),ord.buyer_name)))<>'BOTAS POSTAL' OR ord.status<>'CONFIRMED'
    OR ord.stage<>'RENOVACAO' OR ord.spaces_subtotal IS DISTINCT FROM 9312 OR ord.fees_total<>107 OR ord.negotiated_total<>9419
    OR ord.installment_count<>17 OR (SELECT count(*) FROM public.lot_sale_order_items WHERE order_id=target AND contract_state<>'CANCELLED')<>4
    THEN RAISE EXCEPTION 'BOTAS_ORDER_CHANGED'; END IF;
  PERFORM l.id FROM public.commercial_lots l JOIN public.map_entities e ON e.id=l.entity_id
    WHERE l.project_id=ord.project_id AND e.parent_entity_id=pavilion AND l.archived_at IS NULL
      AND l.lot_number IN ('43','44','45','46','96','97','98','99') ORDER BY l.id FOR UPDATE OF l;
  SELECT jsonb_agg(jsonb_build_object('item_id',i.id,'lot_id',dst.id) ORDER BY src.lot_number),
    array_agg(src.id),jsonb_agg(jsonb_build_array(i.signed_at,i.signed_by,i.item_total) ORDER BY src.lot_number)
  INTO pairs,origins,prior_signatures
  FROM (VALUES ('43','96'),('44','97'),('45','98'),('46','99')) m(old_number,new_number)
  JOIN public.commercial_lots src ON src.project_id=ord.project_id AND src.lot_number=m.old_number AND src.archived_at IS NULL
  JOIN public.map_entities se ON se.id=src.entity_id AND se.parent_entity_id=pavilion
  JOIN public.lot_sale_order_items i ON i.order_id=target AND i.lot_id=src.id AND i.contract_state='SIGNED'
  JOIN public.commercial_lots dst ON dst.project_id=ord.project_id AND dst.lot_number=m.new_number AND dst.archived_at IS NULL
  JOIN public.map_entities de ON de.id=dst.entity_id AND de.parent_entity_id=pavilion
  JOIN public.commercial_lot_pricing_2028 pr ON pr.lot_id=dst.id
  WHERE src.status='SOLD' AND dst.status='AVAILABLE' AND src.official_area_sqm=3 AND dst.official_area_sqm=3
    AND pr.renovacao_total=2328 AND i.item_total=2328;
  IF jsonb_array_length(pairs) IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'BOTAS_MODULES_CHANGED'; END IF;
  PERFORM id FROM public.lot_contracts WHERE lot_id=ANY(origins) AND is_active FOR UPDATE;
  IF (SELECT count(*) FROM public.lot_contracts WHERE lot_id=ANY(origins) AND is_active)<>2
    OR (SELECT count(*) FROM public.lot_contracts WHERE lot_id=ANY(origins) AND is_active AND scope='LOT' AND id=ANY(docs))<>2
    THEN RAISE EXCEPTION 'BOTAS_DOCUMENTS_CHANGED'; END IF;
  PERFORM id FROM public.lot_sale_installments WHERE order_id=target FOR UPDATE;
  SELECT jsonb_agg(to_jsonb(n) ORDER BY installment_number) INTO prior_plan FROM public.lot_sale_installments n WHERE order_id=target;
  IF jsonb_array_length(prior_plan) IS DISTINCT FROM 17 THEN RAISE EXCEPTION 'BOTAS_PLAN_CHANGED'; END IF;

  PERFORM public._relocate_signed_sale_modules(target,pairs,ord.updated_at,
    'Troca de local no Pavilhão 13 · módulos 43–46 para 96–99 · migração 20261130170100',version);
  IF (SELECT count(*) FROM public.lot_contracts c JOIN public.lot_sale_order_items i ON i.sale_id=c.sale_id
      WHERE c.id=ANY(docs) AND NOT c.is_active AND i.order_id=target AND i.contract_state='CANCELLED')<>2
    OR (SELECT count(*) FROM public.commercial_sale_eligibility WHERE lot_id=ANY(origins) AND status='AVAILABLE' AND is_sellable)<>4
    OR (SELECT jsonb_agg(jsonb_build_array(i.signed_at,i.signed_by,i.item_total) ORDER BY l.lot_number)
      FROM public.lot_sale_order_items i JOIN public.commercial_lots l ON l.id=i.lot_id
      JOIN public.lot_sales s ON s.id=i.sale_id AND s.lot_id=l.id AND s.status='CONFIRMED'
      WHERE i.order_id=target AND i.contract_state='SIGNED' AND l.status='SOLD') IS DISTINCT FROM prior_signatures
    OR (SELECT jsonb_agg(to_jsonb(n) ORDER BY installment_number) FROM public.lot_sale_installments n WHERE order_id=target) IS DISTINCT FROM prior_plan
    THEN RAISE EXCEPTION 'BOTAS_RELOCATION_VALIDATION_FAILED'; END IF;
END $relocate$;
