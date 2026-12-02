DO $deploy$
DECLARE
  body constant text := $migration_20261202220000$SET LOCAL lock_timeout = '8s';

-- Política prospectiva. O snapshot de tabela e as vendas anteriores conservam seus valores.
ALTER TABLE public.lot_sale_orders
  ADD COLUMN pix_discount_rate smallint NOT NULL DEFAULT 0,
  ADD COLUMN pix_discount_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD CONSTRAINT lot_sale_orders_pix_discount_check CHECK (
    (pix_discount_rate = 0 AND pix_discount_amount = 0)
    OR (
      pix_discount_rate = 10 AND payment_method = 'PIX' AND payment_type = 'CASH'
      AND installment_count = 1 AND spaces_subtotal IS NOT NULL
      AND pix_discount_amount = round((spaces_subtotal + fees_total) / 10, 2)
      AND negotiated_total = spaces_subtotal + fees_total - pix_discount_amount
    )
  );

ALTER TABLE public.lot_sales
  ADD COLUMN pix_net_amount numeric(14,2),
  ADD COLUMN pix_net_fee numeric(14,2),
  ADD CONSTRAINT lot_sales_pix_allocation_check CHECK (
    (pix_net_amount IS NULL AND pix_net_fee IS NULL)
    OR (pix_net_amount IS NOT NULL AND pix_net_fee IS NOT NULL AND pix_net_fee BETWEEN 0 AND pix_net_amount)
  );

-- Rateia espaços e taxas líquidos em separado para conciliar por lote,
-- inclusive em assinaturas parciais. Cada linha recebe a diferença entre
-- os acumulados anterior e atual, arredondados em centavos inteiros.
CREATE FUNCTION app_private.allocate_commercial_pix_sale(p_order_id uuid)
RETURNS void LANGUAGE sql SET search_path = public, pg_temp AS $$
  WITH totals AS (
    SELECT id, spaces_subtotal, negotiated_total, fees_total - round(fees_total / 10, 2) AS net_fees
    FROM public.lot_sale_orders WHERE id = p_order_id AND pix_discount_rate = 10 AND spaces_subtotal > 0
  ), weights AS (
    SELECT i.sale_id, i.item_total, o.spaces_subtotal,
      sum(i.item_total) OVER (ORDER BY i.id ROWS UNBOUNDED PRECEDING) AS running_total,
      o.net_fees, o.negotiated_total - o.net_fees AS net_spaces
    FROM totals o JOIN public.lot_sale_order_items i ON i.order_id = o.id
    WHERE i.contract_state IN ('PENDING_SIGNATURE', 'SIGNED', 'LEGACY_UNVERIFIED')
  ), allocation AS (
    SELECT sale_id,
      (div(200 * net_spaces * running_total + spaces_subtotal, 2 * spaces_subtotal)
        - div(200 * net_spaces * (running_total - item_total) + spaces_subtotal, 2 * spaces_subtotal)) / 100.0 AS space_amount,
      (div(200 * net_fees * running_total + spaces_subtotal, 2 * spaces_subtotal)
        - div(200 * net_fees * (running_total - item_total) + spaces_subtotal, 2 * spaces_subtotal)) / 100.0 AS fee_amount
    FROM weights
  )
  UPDATE public.lot_sales s SET pix_net_amount = a.space_amount + a.fee_amount, pix_net_fee = a.fee_amount
  FROM allocation a WHERE s.id = a.sale_id;
$$;
REVOKE ALL ON FUNCTION app_private.allocate_commercial_pix_sale(uuid) FROM PUBLIC, anon, authenticated;

-- Guarda a condição da venda na versão do documento que a acompanhou.
-- O arquivo e as versões anteriores continuam sob o fluxo normal de contratos.
CREATE TABLE app_private.commercial_contract_pix_terms (
  version_id uuid PRIMARY KEY REFERENCES public.lot_contract_versions(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.map_projects(id),
  order_id uuid NOT NULL,
  gross numeric(14,2) NOT NULL,
  discount numeric(14,2) NOT NULL,
  net numeric(14,2) NOT NULL,
  CHECK (discount = round(gross / 10, 2) AND net = gross - discount)
);
REVOKE ALL ON TABLE app_private.commercial_contract_pix_terms FROM PUBLIC, anon, authenticated;

CREATE FUNCTION app_private.snapshot_commercial_contract_pix_terms()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO app_private.commercial_contract_pix_terms (version_id, project_id, order_id, gross, discount, net)
  SELECT NEW.id, o.project_id, o.id, o.spaces_subtotal + o.fees_total, o.pix_discount_amount, o.negotiated_total
  FROM public.lot_contracts c
  LEFT JOIN public.lot_sale_order_items i ON c.scope = 'LOT' AND i.sale_id = c.sale_id
    AND i.lot_id = c.lot_id AND i.contract_state <> 'CANCELLED'
  JOIN public.lot_sale_orders o ON o.id = coalesce(c.order_id, i.order_id)
  WHERE c.id = NEW.contract_id AND o.pix_discount_rate = 10;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION app_private.snapshot_commercial_contract_pix_terms() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER commercial_contract_pix_terms_snapshot AFTER INSERT ON public.lot_contract_versions
FOR EACH ROW EXECUTE FUNCTION app_private.snapshot_commercial_contract_pix_terms();

CREATE OR REPLACE FUNCTION public.commercial_contract_versions_json(p_contract public.lot_contracts, p_lot_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'version', v.version, 'storagePath', v.storage_path, 'originalName', v.original_name,
    'mimeType', v.mime_type, 'fileSize', v.file_size, 'uploadedAt', v.uploaded_at, 'supersededAt', v.superseded_at,
    'coveredLotIds', v.covered_lot_ids, 'uploadedBy', v.uploaded_by, 'uploadedByName', profile.full_name,
    'pixTerms', CASE WHEN term.version_id IS NOT NULL AND public.map_has_explicit_capability(project.org_id, 'map.manage_sales') IS TRUE
      THEN jsonb_build_object('reference', 'PV-' || upper(left(term.order_id::text, 8)),
        'gross', term.gross, 'discount', term.discount, 'net', term.net) END
  ) ORDER BY v.version DESC), '[]'::jsonb)
  FROM public.lot_contract_versions v
  LEFT JOIN public.profiles profile ON profile.user_id = v.uploaded_by
  LEFT JOIN app_private.commercial_contract_pix_terms term ON term.version_id = v.id
  LEFT JOIN public.map_projects project ON project.id = term.project_id
  WHERE v.contract_id = p_contract.id
    AND (p_lot_id IS NULL OR p_contract.scope = 'LOT' OR p_lot_id = ANY(v.covered_lot_ids)
      OR (v.covered_lot_ids IS NULL AND v.version = p_contract.active_version AND EXISTS (
        SELECT 1 FROM public.lot_contract_lots cl WHERE cl.contract_id = v.contract_id AND cl.lot_id = p_lot_id
      )));
$$;

CREATE OR REPLACE FUNCTION public.register_commercial_sale_order_core(p_idempotency_key text, p_stage text, p_lot_ids uuid[], p_buyer_name text, p_document_number text, p_phone text, p_email text, p_payment_type text, p_installment_count integer, p_payment_method text, p_first_due_date date, p_installments jsonb, p_expected_total numeric, p_notes text, p_exhibitor_id uuid DEFAULT NULL::uuid, p_fee_admin numeric DEFAULT 0, p_fee_ppci numeric DEFAULT 0, p_fee_cleaning_license numeric DEFAULT 0)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_existing public.lot_sale_orders%ROWTYPE; v_project_id uuid; v_org_id uuid; v_order_id uuid; v_lot record;
  v_price numeric; v_total numeric := 0; v_area numeric := 0; v_rule_id uuid; v_rule_label text;
  v_item_total numeric; v_sale_id uuid; v_inst jsonb; v_inst_sum numeric := 0; v_count integer := 0;
  v_sellable boolean; v_salesperson_name text; v_fees numeric; v_final numeric; v_n integer; v_type text; v_method text;
  v_fa numeric := round(coalesce(p_fee_admin,0),2); v_fp numeric := round(coalesce(p_fee_ppci,0),2); v_fc numeric := round(coalesce(p_fee_cleaning_license,0),2);
  v_idx integer := 0; v_pix_rate smallint; v_pix_discount numeric;
BEGIN
  IF coalesce(trim(p_idempotency_key), '') = '' THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED'; END IF;
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('sale_order:' || trim(p_idempotency_key)));
  SELECT * INTO v_existing FROM public.lot_sale_orders WHERE idempotency_key = trim(p_idempotency_key);
  IF FOUND THEN
    SELECT org_id INTO v_org_id FROM public.map_projects WHERE id = v_existing.project_id;
    IF NOT public.map_has_explicit_capability(v_org_id, 'map.manage_sales')
       OR v_existing.salesperson_user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF p_stage IS NULL OR p_stage NOT IN ('RENOVACAO','SEGUNDA_ETAPA') THEN RAISE EXCEPTION 'INVALID_STAGE'; END IF;
  IF p_lot_ids IS NULL OR array_length(p_lot_ids, 1) IS NULL THEN RAISE EXCEPTION 'NO_LOTS_SELECTED'; END IF;
  IF coalesce(trim(p_buyer_name), '') = '' THEN RAISE EXCEPTION 'BUYER_REQUIRED'; END IF;
  IF v_fa < 0 OR v_fp < 0 OR v_fc < 0 THEN RAISE EXCEPTION 'INVALID_FEE'; END IF;
  v_fees := v_fa + v_fp + v_fc;

  v_method := upper(coalesce(trim(p_payment_method), ''));
  IF v_method NOT IN ('PIX','BOLETO_AVISTA','BOLETO_PARCELADO') THEN RAISE EXCEPTION 'INVALID_PAYMENT_METHOD'; END IF;
  v_n := coalesce(jsonb_array_length(p_installments), 0);
  IF v_method IN ('PIX','BOLETO_AVISTA') AND v_n <> 1 THEN RAISE EXCEPTION 'INSTALLMENT_COUNT_INVALID'; END IF;
  IF v_method = 'BOLETO_PARCELADO' AND (v_n < 2 OR v_n > 36) THEN RAISE EXCEPTION 'INSTALLMENT_COUNT_INVALID'; END IF;
  v_type := CASE WHEN v_method = 'BOLETO_PARCELADO' THEN 'INSTALLMENTS' ELSE 'CASH' END;

  v_salesperson_name := coalesce((SELECT nullif(btrim(p.full_name), '') FROM public.profiles AS p WHERE p.user_id = auth.uid()), 'Equipe comercial');

  SELECT l.project_id INTO v_project_id FROM public.commercial_lots l WHERE l.id = p_lot_ids[1];
  IF v_project_id IS NULL THEN RAISE EXCEPTION 'LOT_NOT_FOUND'; END IF;
  SELECT org_id INTO v_org_id FROM public.map_projects WHERE id = v_project_id;
  IF NOT public.map_has_explicit_capability(v_org_id, 'map.manage_sales') THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  IF p_exhibitor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.commercial_exhibitors WHERE id = p_exhibitor_id AND org_id = v_org_id) THEN
    RAISE EXCEPTION 'EXHIBITOR_NOT_FOUND';
  END IF;

  INSERT INTO public.lot_sale_orders (
    project_id, buyer_name, document_number, phone, email, stage, official_area_total, negotiated_total, payment_type, installment_count,
    payment_method, first_due_date, notes, salesperson_user_id, idempotency_key, exhibitor_id, fee_admin, fee_ppci, fee_cleaning_license, fees_total, spaces_subtotal
  ) VALUES (
    v_project_id, trim(p_buyer_name), nullif(trim(p_document_number), ''), nullif(trim(p_phone), ''), nullif(trim(p_email), ''), p_stage, 0, 0, v_type, v_n,
    v_method, (p_installments->0->>'due_date')::date, nullif(trim(p_notes), ''), auth.uid(), trim(p_idempotency_key), p_exhibitor_id, v_fa, v_fp, v_fc, v_fees, 0
  ) RETURNING id INTO v_order_id;

  FOR v_lot IN SELECT l.* FROM public.commercial_lots l WHERE l.id = ANY(p_lot_ids) AND l.archived_at IS NULL ORDER BY l.id FOR UPDATE LOOP
    v_count := v_count + 1;
    IF v_lot.project_id <> v_project_id THEN RAISE EXCEPTION 'LOT_PROJECT_MISMATCH:%', v_lot.public_identifier; END IF;
    SELECT e.is_sellable INTO v_sellable FROM public.commercial_sale_eligibility e WHERE e.lot_id = v_lot.id;
    IF v_sellable IS NOT TRUE THEN RAISE EXCEPTION 'LOT_NOT_SELLABLE:%', v_lot.public_identifier; END IF;
    SELECT CASE WHEN p_stage = 'RENOVACAO' THEN v.renovacao_price_per_sqm ELSE v.segunda_price_per_sqm END,
           CASE WHEN p_stage = 'RENOVACAO' THEN v.renovacao_rule_id ELSE v.segunda_rule_id END,
           CASE WHEN p_stage = 'RENOVACAO' THEN v.renovacao_rule_label ELSE v.segunda_rule_label END,
           CASE WHEN p_stage = 'RENOVACAO' THEN v.renovacao_total ELSE v.segunda_total END
      INTO v_price, v_rule_id, v_rule_label, v_item_total FROM public.commercial_lot_pricing_2028 v WHERE v.lot_id = v_lot.id;
    IF v_item_total IS NULL OR v_item_total <= 0
      OR (v_lot.commercial_unit='SQUARE_METER' AND (coalesce(v_price,0)<=0 OR coalesce(v_lot.official_area_sqm,0)<=0)) THEN
      RAISE EXCEPTION 'LOT_WITHOUT_OFFICIAL_PRICE:%', v_lot.public_identifier;
    END IF;
    v_total := v_total + v_item_total;
    v_area := v_area + coalesce(v_lot.official_area_sqm,0);
    INSERT INTO public.lot_sales (lot_id, buyer_name, document_number, negotiated_value, sale_date, salesperson_user_id, salesperson_name, payment_status, internal_notes, status)
    VALUES (v_lot.id, trim(p_buyer_name), nullif(trim(p_document_number), ''), v_item_total, current_date, auth.uid(), v_salesperson_name, 'PENDING', nullif(trim(p_notes), ''), 'OPEN')
    RETURNING id INTO v_sale_id;
    INSERT INTO public.lot_sale_order_items (order_id, lot_id, public_identifier, official_area_snapshot, price_per_sqm_snapshot, pricing_rule_id, pricing_rule_label, pricing_stage, item_total, original_status, sale_id, contract_state, commercial_unit)
    VALUES (v_order_id, v_lot.id, v_lot.public_identifier, v_lot.official_area_sqm, v_price, v_rule_id, v_rule_label, p_stage, v_item_total, v_lot.status, v_sale_id, 'PENDING_SIGNATURE', v_lot.commercial_unit);
    UPDATE public.lot_reservations SET status = 'CONVERTED', updated_at = now() WHERE lot_id = v_lot.id AND status = 'ACTIVE';
    UPDATE public.lot_negotiations SET status = 'WON', updated_at = now() WHERE lot_id = v_lot.id AND status = 'ACTIVE';
    UPDATE public.commercial_lots SET status = 'SALE_OPEN', updated_by = auth.uid(), updated_at = now() WHERE id = v_lot.id;
    INSERT INTO public.lot_status_history (lot_id, previous_status, new_status, reason, changed_by)
    VALUES (v_lot.id, v_lot.status, 'SALE_OPEN', coalesce(nullif(trim(p_notes), ''), 'Venda em aberto registrada'), auth.uid());
    INSERT INTO public.map_activity_logs (org_id, project_id, entity_id, lot_id, action, before_state, after_state, reason, actor_user_id)
    VALUES (v_org_id, v_lot.project_id, v_lot.entity_id, v_lot.id, 'LOT_SALE_OPEN', jsonb_build_object('status', v_lot.status),
      jsonb_build_object('status', 'SALE_OPEN', 'sale_order_id', v_order_id, 'stage', p_stage, 'item_total', v_item_total), 'Venda em aberto registrada', auth.uid());
  END LOOP;

  IF v_count <> array_length(p_lot_ids, 1) THEN RAISE EXCEPTION 'LOT_UNAVAILABLE_OR_MISSING'; END IF;
  v_pix_rate := CASE WHEN v_method = 'PIX' AND v_type = 'CASH' THEN 10 ELSE 0 END;
  v_pix_discount := round((v_total + v_fees) * v_pix_rate / 100, 2);
  v_final := v_total + v_fees - v_pix_discount;
  IF p_expected_total IS DISTINCT FROM v_final THEN RAISE EXCEPTION 'TOTAL_MISMATCH:%:%', p_expected_total, v_final; END IF;

  FOR v_inst IN SELECT * FROM jsonb_array_elements(p_installments) LOOP
    v_idx := v_idx + 1;
    IF (v_inst->>'amount')::numeric <= 0 OR round((v_inst->>'amount')::numeric, 2) <> (v_inst->>'amount')::numeric THEN RAISE EXCEPTION 'INSTALLMENT_AMOUNT_INVALID'; END IF;
    IF (v_inst->>'due_date') IS NULL OR (v_inst->>'due_date') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'INSTALLMENT_DATE_INVALID'; END IF;
    v_inst_sum := v_inst_sum + (v_inst->>'amount')::numeric;
    INSERT INTO public.lot_sale_installments (order_id, installment_number, due_date, amount)
    VALUES (v_order_id, v_idx, (v_inst->>'due_date')::date, (v_inst->>'amount')::numeric);
  END LOOP;
  IF v_inst_sum <> v_final THEN RAISE EXCEPTION 'INSTALLMENTS_MISMATCH:%:%', v_inst_sum, v_final; END IF;

  UPDATE public.lot_sale_orders SET official_area_total = v_area, spaces_subtotal = v_total,
    negotiated_total = v_final, pix_discount_rate = v_pix_rate, pix_discount_amount = v_pix_discount, updated_at = now()
  WHERE id = v_order_id;
  IF v_pix_rate = 10 THEN PERFORM app_private.allocate_commercial_pix_sale(v_order_id); END IF;
  RETURN v_order_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public._revise_sale_order_items_core(p_order_id uuid, p_add_lot_ids uuid[], p_remove_item_ids uuid[], p_fee_admin numeric, p_fee_ppci numeric, p_fee_cleaning numeric, p_installment_count integer, p_reason text, p_expected_updated_at timestamp with time zone, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.lot_sale_orders%ROWTYPE; v_org uuid; v_item record; v_lot record;
  v_add uuid[] := coalesce(p_add_lot_ids, '{}'); v_rem uuid[] := coalesce(p_remove_item_ids, '{}');
  v_removed_lots uuid[] := '{}'; v_new_state text; v_new_status text; v_price numeric; v_ppsqm numeric;
  v_rule uuid; v_rule_label text; v_sale_id uuid; v_ref record; v_before jsonb; v_after jsonb;
  v_subtotal numeric; v_area numeric; v_fees numeric; v_total numeric; v_paid numeric; v_paid_n int;
  v_count int; v_open_n int; v_last_due date; v_cents bigint; v_each bigint; v_i int; v_n int; v_reason text;
  v_active int; v_scopes text[]; v_has_food boolean; v_sellable boolean; v_pix_discount numeric;
BEGIN
  v_reason := nullif(btrim(coalesce(p_reason,'')), '');
  IF v_reason IS NULL THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF array_length(v_add,1) IS NULL AND array_length(v_rem,1) IS NULL
     AND p_fee_admin IS NULL AND p_fee_ppci IS NULL AND p_fee_cleaning IS NULL AND p_installment_count IS NULL THEN
    RAISE EXCEPTION 'NOTHING_TO_CHANGE'; END IF;
  SELECT * INTO v_order FROM public.lot_sale_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF v_order.status <> 'CONFIRMED' THEN RAISE EXCEPTION 'ORDER_NOT_ACTIVE'; END IF;
  IF p_expected_updated_at IS NOT NULL AND date_trunc('milliseconds', v_order.updated_at) <> date_trunc('milliseconds', p_expected_updated_at) THEN
    RAISE EXCEPTION 'ORDER_CHANGED'; END IF;
  SELECT org_id INTO v_org FROM public.map_projects WHERE id = v_order.project_id;

  SELECT array_agg(DISTINCT public.commercial_sale_revision_scope(i.lot_id)),
         coalesce(bool_or(i.commercial_unit='FOOD_POINT'),false)
    INTO v_scopes, v_has_food
    FROM public.lot_sale_order_items i WHERE i.order_id=p_order_id AND i.contract_state<>'CANCELLED';
  IF EXISTS (SELECT 1 FROM unnest(v_add) AS add(lot_id)
    WHERE NOT coalesce(public.commercial_sale_revision_scope(add.lot_id)=ANY(v_scopes),false)) THEN
    RAISE EXCEPTION 'LOT_OUTSIDE_ORDER_SCOPE';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lot_sale_order_items i
    WHERE i.order_id=p_order_id AND i.id=ANY(v_rem) AND i.lot_id=ANY(v_add)) THEN
    RAISE EXCEPTION 'LOT_ALREADY_IN_ORDER';
  END IF;
  PERFORM 1 FROM public.commercial_lots l
  WHERE l.id=ANY(v_add) OR l.id IN (
    SELECT lot_id FROM public.lot_sale_order_items WHERE order_id=p_order_id AND id=ANY(v_rem)
  ) ORDER BY l.id FOR UPDATE;

  v_before := jsonb_build_object('lots', (SELECT jsonb_agg(public_identifier ORDER BY public_identifier) FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED')),
    'spaces_subtotal', v_order.spaces_subtotal, 'fees_total', v_order.fees_total, 'pix_discount_amount', v_order.pix_discount_amount, 'negotiated_total', v_order.negotiated_total, 'installment_count', v_order.installment_count);

  -- estado herdado pelos lotes novos
  IF EXISTS (SELECT 1 FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state='PENDING_SIGNATURE' AND NOT (id = ANY(v_rem))) THEN
    v_new_state := 'PENDING_SIGNATURE'; v_new_status := 'SALE_OPEN';
  ELSIF EXISTS (SELECT 1 FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('SIGNED','LEGACY_UNVERIFIED') AND NOT (id = ANY(v_rem))) THEN
    v_new_state := 'SIGNED'; v_new_status := 'SOLD';
  ELSIF (v_has_food OR NOT EXISTS (SELECT FROM public.lot_sale_order_items
    WHERE order_id=p_order_id AND contract_state NOT IN ('SIGNED','CANCELLED'))) AND NOT EXISTS (SELECT 1 FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state='PENDING_SIGNATURE')
    AND EXISTS (SELECT 1 FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('SIGNED','LEGACY_UNVERIFIED')) THEN
    v_new_state := 'SIGNED'; v_new_status := 'SOLD';
  ELSE v_new_state := 'PENDING_SIGNATURE'; v_new_status := 'SALE_OPEN'; END IF;

  -- remoções
  v_n := 0;
  FOR v_item IN SELECT i.*, l.status lot_status, l.entity_id FROM public.lot_sale_order_items i JOIN public.commercial_lots l ON l.id=i.lot_id
     WHERE i.order_id=p_order_id AND i.id = ANY(v_rem) ORDER BY i.id FOR UPDATE OF i, l LOOP
    v_n := v_n + 1;
    IF v_item.contract_state NOT IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED') THEN RAISE EXCEPTION 'ITEM_NOT_ACTIVE:%', v_item.public_identifier; END IF;
    UPDATE public.lot_sale_order_items SET contract_state='CANCELLED', cancelled_at=now(), cancelled_by=p_actor WHERE id=v_item.id;
    UPDATE public.lot_sales SET status='REVERTED', reverted_at=now(), reverted_by=p_actor WHERE id=v_item.sale_id AND status IN ('OPEN','CONFIRMED');
    UPDATE public.commercial_lots SET status='AVAILABLE', updated_by=p_actor, updated_at=now() WHERE id=v_item.lot_id;
    INSERT INTO public.lot_status_history (lot_id, previous_status, new_status, reason, changed_by) VALUES (v_item.lot_id, v_item.lot_status, 'AVAILABLE', 'Retirado da venda: '||v_reason, p_actor);
    INSERT INTO public.map_activity_logs (org_id, project_id, entity_id, lot_id, action, before_state, after_state, reason, actor_user_id)
    VALUES (v_org, v_order.project_id, v_item.entity_id, v_item.lot_id, 'LOT_SALE_ITEM_REMOVED', jsonb_build_object('status', v_item.lot_status),
      jsonb_build_object('status','AVAILABLE','sale_order_id',p_order_id,'item_id',v_item.id), v_reason, p_actor);
    UPDATE public.lot_contract_lots cl SET removed_at=now()
    FROM public.lot_contracts c WHERE cl.contract_id=c.id AND c.order_id=p_order_id
      AND c.scope='ORDER_ITEMS' AND cl.lot_id=v_item.lot_id AND cl.removed_at IS NULL;
    v_removed_lots := v_removed_lots || v_item.lot_id;
  END LOOP;
  IF v_n <> coalesce(array_length(v_rem,1),0) THEN RAISE EXCEPTION 'ITEM_NOT_IN_ORDER'; END IF;

  -- adições
  SELECT * INTO v_ref FROM public.lot_sales s WHERE s.id = (SELECT sale_id FROM public.lot_sale_order_items WHERE order_id=p_order_id AND sale_id IS NOT NULL ORDER BY created_at LIMIT 1);
  v_n := 0;
  FOR v_lot IN SELECT l.*, pr.renovacao_total, pr.renovacao_price_per_sqm, pr.renovacao_rule_id, pr.renovacao_rule_label,
        pr.segunda_total, pr.segunda_price_per_sqm, pr.segunda_rule_id, pr.segunda_rule_label
      FROM public.commercial_lots l LEFT JOIN public.commercial_lot_pricing_2028 pr ON pr.lot_id=l.id
     WHERE l.id = ANY(v_add) ORDER BY l.id FOR UPDATE OF l LOOP
    v_n := v_n + 1;
    IF v_lot.project_id <> v_order.project_id OR v_lot.archived_at IS NOT NULL THEN RAISE EXCEPTION 'LOT_NOT_IN_PROJECT:%', v_lot.public_identifier; END IF;
    IF v_lot.status <> 'AVAILABLE' THEN RAISE EXCEPTION 'LOT_NOT_AVAILABLE:%', v_lot.public_identifier; END IF;
    IF v_lot.commercial_unit='FOOD_POINT' THEN
      SELECT is_sellable INTO v_sellable FROM public.commercial_sale_eligibility WHERE lot_id=v_lot.id;
      IF v_sellable IS NOT TRUE THEN RAISE EXCEPTION 'LOT_NOT_AVAILABLE:%', v_lot.public_identifier; END IF;
    END IF;
    IF v_order.stage = 'RENOVACAO' THEN v_price := v_lot.renovacao_total; v_ppsqm := v_lot.renovacao_price_per_sqm; v_rule := v_lot.renovacao_rule_id; v_rule_label := v_lot.renovacao_rule_label;
    ELSE v_price := v_lot.segunda_total; v_ppsqm := v_lot.segunda_price_per_sqm; v_rule := v_lot.segunda_rule_id; v_rule_label := v_lot.segunda_rule_label; END IF;
    IF v_price IS NULL THEN RAISE EXCEPTION 'LOT_PRICE_UNAVAILABLE:%', v_lot.public_identifier; END IF;
    INSERT INTO public.lot_sales (lot_id, buyer_name, buyer_trade_name, document_number, negotiated_value, sale_date, salesperson_user_id, salesperson_name, internal_notes, payment_status, status)
    VALUES (v_lot.id, v_order.buyer_name, v_order.buyer_trade_name, v_order.document_number, v_price, coalesce(v_ref.sale_date, current_date),
      coalesce(v_ref.salesperson_user_id, v_order.salesperson_user_id), v_ref.salesperson_name, v_ref.internal_notes, 'PENDING',
      CASE WHEN v_new_state='SIGNED' THEN 'CONFIRMED' ELSE 'OPEN' END) RETURNING id INTO v_sale_id;
    INSERT INTO public.lot_sale_order_items (order_id, lot_id, public_identifier, official_area_snapshot, price_per_sqm_snapshot, pricing_rule_id, pricing_rule_label, pricing_stage, item_total, original_status, sale_id, contract_state, signed_at, signed_by, commercial_unit)
    VALUES (p_order_id, v_lot.id, v_lot.public_identifier, v_lot.official_area_sqm, v_ppsqm, v_rule, v_rule_label, v_order.stage, v_price, 'AVAILABLE', v_sale_id,
      v_new_state, CASE WHEN v_new_state='SIGNED' THEN now() END, CASE WHEN v_new_state='SIGNED' THEN p_actor END, v_lot.commercial_unit);
    UPDATE public.commercial_lots SET status=v_new_status, updated_by=p_actor, updated_at=now() WHERE id=v_lot.id;
    INSERT INTO public.lot_status_history (lot_id, previous_status, new_status, reason, changed_by) VALUES (v_lot.id, 'AVAILABLE', v_new_status, 'Adicionado à venda: '||v_reason, p_actor);
    INSERT INTO public.map_activity_logs (org_id, project_id, entity_id, lot_id, action, before_state, after_state, reason, actor_user_id)
    VALUES (v_org, v_order.project_id, v_lot.entity_id, v_lot.id, 'LOT_SALE_ITEM_ADDED', jsonb_build_object('status','AVAILABLE'),
      jsonb_build_object('status',v_new_status,'sale_order_id',p_order_id), v_reason, p_actor);
    -- Orders with food points retain the selected coverage of each file.
    IF NOT v_has_food AND v_lot.commercial_unit='SQUARE_METER' THEN
      INSERT INTO public.lot_contract_lots (contract_id, lot_id, created_by)
        SELECT c.id, v_lot.id, p_actor FROM public.lot_contracts c WHERE c.order_id=p_order_id AND c.scope='ORDER_ITEMS'
      ON CONFLICT (contract_id, lot_id) DO UPDATE SET removed_at=NULL;
    END IF;
  END LOOP;
  IF v_n <> coalesce(array_length(v_add,1),0) THEN RAISE EXCEPTION 'LOT_NOT_FOUND'; END IF;

  SELECT count(*) INTO v_active FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED');
  IF v_active = 0 THEN RAISE EXCEPTION 'ORDER_WOULD_BE_EMPTY'; END IF;

  -- totais
  SELECT coalesce(sum(item_total),0), coalesce(sum(official_area_snapshot),0) INTO v_subtotal, v_area
    FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED');
  UPDATE public.lot_sale_orders SET
    fee_admin = coalesce(p_fee_admin, fee_admin), fee_ppci = coalesce(p_fee_ppci, fee_ppci), fee_cleaning_license = coalesce(p_fee_cleaning, fee_cleaning_license)
   WHERE id=p_order_id RETURNING * INTO v_order;
  v_fees := coalesce(v_order.fee_admin,0)+coalesce(v_order.fee_ppci,0)+coalesce(v_order.fee_cleaning_license,0);
  v_pix_discount := round((v_subtotal + v_fees) * v_order.pix_discount_rate / 100, 2);
  v_total := v_subtotal + v_fees - v_pix_discount;

  -- parcelas
  SELECT coalesce(sum(amount),0), count(*) INTO v_paid, v_paid_n FROM public.lot_sale_installments WHERE order_id=p_order_id AND (payment_status='PAID' OR paid_at IS NOT NULL);
  SELECT count(*), max(due_date) INTO v_open_n, v_last_due FROM public.lot_sale_installments WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL;
  v_count := coalesce(p_installment_count, v_order.installment_count, v_paid_n + v_open_n);
  IF v_order.pix_discount_rate = 10 AND v_count <> 1 THEN RAISE EXCEPTION 'INVALID_INSTALLMENT_COUNT'; END IF;
  IF v_order.pix_discount_rate = 10 AND v_paid_n > 0 AND v_total <> v_order.negotiated_total THEN
    RAISE EXCEPTION 'PIX_PAID_TOTAL_CHANGED';
  END IF;
  IF v_has_food AND (v_count<1 OR v_count>36 OR (p_installment_count IS NOT NULL AND
    ((v_order.payment_method='BOLETO_PARCELADO' AND v_count<2) OR (v_order.payment_method IN ('PIX','BOLETO_AVISTA') AND v_count<>1)))) THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_COUNT';
  END IF;
  IF v_count < v_paid_n + 1 AND v_total > v_paid THEN RAISE EXCEPTION 'INVALID_INSTALLMENT_COUNT'; END IF;
  IF v_total < v_paid THEN RAISE EXCEPTION 'TOTAL_BELOW_PAID'; END IF;
  IF (v_open_n + v_paid_n) > 0 AND (v_total <> v_order.negotiated_total OR v_count <> v_paid_n + v_open_n) THEN
    -- remove excedentes e cria faltantes mantendo vencimentos existentes
    DELETE FROM public.lot_sale_installments WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL AND installment_number > v_count;
    v_last_due := coalesce((SELECT max(due_date) FROM public.lot_sale_installments WHERE order_id=p_order_id), v_order.first_due_date, current_date);
    FOR v_i IN (SELECT coalesce(max(installment_number),0)+1 FROM public.lot_sale_installments WHERE order_id=p_order_id)..v_count LOOP
      v_last_due := (v_last_due + interval '1 month')::date;
      INSERT INTO public.lot_sale_installments (order_id, installment_number, due_date, amount, payment_status) VALUES (p_order_id, v_i, v_last_due, 0, 'PENDING');
    END LOOP;
    SELECT count(*) INTO v_open_n FROM public.lot_sale_installments WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL;
    IF v_open_n > 0 THEN
      v_cents := round((v_total - v_paid) * 100);
      v_each := v_cents / v_open_n;
      UPDATE public.lot_sale_installments SET amount = v_each / 100.0, updated_at = now() WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL;
      UPDATE public.lot_sale_installments SET amount = (v_each + (v_cents - v_each * v_open_n)) / 100.0
       WHERE id = (SELECT id FROM public.lot_sale_installments WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL ORDER BY installment_number DESC LIMIT 1);
    END IF;
    v_count := v_paid_n + v_open_n;
  END IF;

  UPDATE public.lot_sale_orders SET spaces_subtotal=v_subtotal, official_area_total=v_area,
    fees_total=v_fees, negotiated_total=v_total, pix_discount_amount=v_pix_discount,
    installment_count = CASE WHEN (v_open_n + v_paid_n) > 0 THEN v_count ELSE installment_count END, updated_at=now()
   WHERE id=p_order_id RETURNING * INTO v_order;

  IF v_order.pix_discount_rate = 10 THEN PERFORM app_private.allocate_commercial_pix_sale(p_order_id); END IF;
  v_after := jsonb_build_object('lots', (SELECT jsonb_agg(public_identifier ORDER BY public_identifier) FROM public.lot_sale_order_items WHERE order_id=p_order_id AND contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED')),
    'spaces_subtotal', v_order.spaces_subtotal, 'fees_total', v_order.fees_total, 'pix_discount_amount', v_order.pix_discount_amount, 'negotiated_total', v_order.negotiated_total, 'installment_count', v_order.installment_count);
  INSERT INTO public.lot_sale_order_revisions (order_id, added_lot_ids, removed_lot_ids, before_state, after_state, reason, actor_user_id)
  VALUES (p_order_id, v_add, v_removed_lots, v_before, v_after, v_reason, p_actor);
  RETURN jsonb_build_object('orderId', p_order_id, 'before', v_before, 'after', v_after, 'updatedAt', v_order.updated_at);
END; $function$;

CREATE OR REPLACE FUNCTION public._cancel_sale_order_items_core(p_order_id uuid, p_item_ids uuid[], p_reason text, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE
  v_order public.lot_sale_orders%ROWTYPE; v_org_id uuid; v_item record; v_has_food boolean;
  v_cancelled integer := 0; v_skipped integer := 0; v_remaining integer; v_open_items integer;
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Venda cancelada');
BEGIN
  IF p_item_ids IS NULL OR array_length(p_item_ids, 1) IS NULL THEN RAISE EXCEPTION 'NO_ITEMS_SELECTED'; END IF;
  SELECT * INTO v_order FROM public.lot_sale_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  SELECT org_id INTO v_org_id FROM public.map_projects WHERE id = v_order.project_id;
  IF v_order.status <> 'CONFIRMED' THEN RAISE EXCEPTION 'ORDER_NOT_ACTIVE'; END IF;

  FOR v_item IN
    SELECT i.*, l.status AS lot_status, l.entity_id, l.project_id AS lot_project_id
      FROM public.lot_sale_order_items i JOIN public.commercial_lots l ON l.id = i.lot_id
     WHERE i.order_id = p_order_id AND i.id = ANY(p_item_ids)
     ORDER BY i.id FOR UPDATE OF i, l
  LOOP
    IF v_item.contract_state = 'CANCELLED' THEN v_skipped := v_skipped + 1; CONTINUE; END IF;
    IF v_item.lot_status NOT IN ('SALE_OPEN','SOLD') THEN
      RAISE EXCEPTION 'LOT_NOT_SOLD:%', v_item.public_identifier;
    END IF;
    IF EXISTS (SELECT 1 FROM public.lot_sale_order_items o JOIN public.lot_sale_orders so ON so.id=o.order_id
               WHERE o.lot_id=v_item.lot_id AND o.order_id<>p_order_id AND so.status='CONFIRMED'
                 AND o.contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED')) THEN
      RAISE EXCEPTION 'LOT_IN_OTHER_SALE:%', v_item.public_identifier;
    END IF;
    UPDATE public.lot_sale_order_items SET contract_state='CANCELLED', cancelled_at=now(), cancelled_by=p_actor WHERE id=v_item.id;
    UPDATE public.lot_contract_lots cl SET removed_at=now() FROM public.lot_contracts c
     WHERE cl.contract_id=c.id AND c.order_id=p_order_id AND cl.lot_id=v_item.lot_id AND cl.removed_at IS NULL;
    UPDATE public.lot_sales SET status='REVERTED', reverted_at=now(), reverted_by=p_actor
     WHERE id=v_item.sale_id AND status IN ('OPEN','CONFIRMED');
    UPDATE public.commercial_lots SET status='AVAILABLE', updated_by=p_actor, updated_at=now() WHERE id=v_item.lot_id;
    INSERT INTO public.lot_status_history (lot_id, previous_status, new_status, reason, changed_by)
    VALUES (v_item.lot_id, v_item.lot_status, 'AVAILABLE', 'VENDA CANCELADA: ' || v_reason, p_actor);
    INSERT INTO public.map_activity_logs (org_id, project_id, entity_id, lot_id, action, before_state, after_state, reason, actor_user_id)
    VALUES (v_org_id, v_item.lot_project_id, v_item.entity_id, v_item.lot_id, 'LOT_SALE_CANCELLED',
      jsonb_build_object('status', v_item.lot_status, 'contract_state', v_item.contract_state, 'buyer', v_order.buyer_name),
      jsonb_build_object('status','AVAILABLE','sale_order_id',p_order_id,'item_id',v_item.id), v_reason, p_actor);
    v_cancelled := v_cancelled + 1;
  END LOOP;

  IF v_cancelled + v_skipped <> array_length(p_item_ids, 1) THEN RAISE EXCEPTION 'ITEM_NOT_IN_ORDER'; END IF;

  SELECT count(*) FILTER (WHERE contract_state='PENDING_SIGNATURE'),
         count(*) FILTER (WHERE contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED'))
    INTO v_remaining, v_open_items FROM public.lot_sale_order_items WHERE order_id=p_order_id;
  SELECT EXISTS (SELECT 1 FROM public.lot_sale_order_items WHERE order_id=p_order_id AND commercial_unit='FOOD_POINT') INTO v_has_food;

  IF v_open_items = 0 THEN
    IF v_order.pix_discount_rate = 10 AND EXISTS (
      SELECT 1 FROM public.lot_sale_installments WHERE order_id=p_order_id AND (payment_status='PAID' OR paid_at IS NOT NULL)
    ) THEN RAISE EXCEPTION 'TOTAL_BELOW_PAID'; END IF;
    UPDATE public.lot_sale_installments SET payment_status='CANCELLED', updated_at=now()
     WHERE order_id=p_order_id AND payment_status='PENDING' AND paid_at IS NULL;
    UPDATE public.lot_sale_orders SET status='REVERTED', reverted_at=now(), reverted_by=p_actor, updated_at=now(),
      notes = concat_ws(E'\n', nullif(notes,''), 'CANCELADA: ' || v_reason)
     WHERE id=p_order_id;
  ELSIF (v_has_food OR v_order.pix_discount_rate = 10) AND v_cancelled > 0 THEN
    PERFORM public._revise_sale_order_items_core(p_order_id,'{}','{}',coalesce(v_order.fee_admin,0),
      NULL,NULL,NULL,v_reason,NULL,p_actor);
  ELSE
    UPDATE public.lot_sale_orders SET updated_at=now() WHERE id=p_order_id;
  END IF;
  RETURN jsonb_build_object('orderId',p_order_id,'cancelled',v_cancelled,'skipped',v_skipped,'pendingRemaining',v_remaining,'orderCancelled',v_open_items=0);
END;
$function$;
REVOKE ALL ON FUNCTION public._cancel_sale_order_items_core(uuid,uuid[],text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._cancel_sale_order_items_core(uuid,uuid[],text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_sale_order_items(p_order_id uuid, p_item_ids uuid[], p_reason text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_org uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT p.org_id INTO v_org FROM public.lot_sale_orders o JOIN public.map_projects p ON p.id=o.project_id WHERE o.id=p_order_id;
  IF v_org IS NULL THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF NOT public.map_has_explicit_capability(v_org, 'map.manage_sales') THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  RETURN public._cancel_sale_order_items_core(p_order_id, p_item_ids, p_reason, auth.uid());
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_commercial_package_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.lot_sale_order_items i
    WHERE i.order_id = NEW.id AND i.commercial_unit = 'FIXED_PACKAGE') THEN
    RETURN NEW;
  END IF;
  IF coalesce(NEW.fee_admin,0) <> 0 OR coalesce(NEW.fee_ppci,0) <> 0
    OR coalesce(NEW.fee_cleaning_license,0) <> 0 OR coalesce(NEW.fees_total,0) <> 0
    OR NEW.negotiated_total IS DISTINCT FROM 252280.00 - NEW.pix_discount_amount OR NEW.spaces_subtotal IS DISTINCT FROM 252280.00 THEN
    RAISE EXCEPTION 'COMMERCIAL_PACKAGE_NO_EXTRA_FEES';
  END IF;
  IF NEW.status = 'REVERTED' AND NEW.status IS DISTINCT FROM OLD.status
    AND EXISTS (SELECT 1 FROM public.lot_sale_installments i WHERE i.order_id = NEW.id
      AND (i.payment_status = 'PAID' OR i.paid_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'TOTAL_BELOW_PAID';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_commercial_sale_order_detail(p_order_id uuid DEFAULT NULL::uuid, p_sale_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_project uuid; v_org uuid; v_docs boolean; v_header jsonb; v_items jsonb; v_inst jsonb := '[]'::jsonb; v_lots uuid[]; v_active_lots uuid[]; v_sales uuid[]; v_active_sales uuid[]; v_contracts jsonb := NULL;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_order_id IS NOT NULL THEN
    SELECT project_id INTO v_project FROM public.lot_sale_orders WHERE id = p_order_id;
  ELSE
    SELECT l.project_id INTO v_project FROM public.lot_sales s JOIN public.commercial_lots l ON l.id = s.lot_id WHERE s.id = p_sale_id;
    v_active_lots := v_lots;
    v_sales := ARRAY[p_sale_id];
    v_active_sales := v_sales;
  END IF;
  IF v_project IS NULL THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  SELECT org_id INTO v_org FROM public.map_projects WHERE id = v_project;
  IF public.map_has_explicit_capability(v_org, 'map.manage_sales') IS NOT TRUE THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  v_docs := public.map_has_explicit_capability(v_org, 'map.manage_contracts') IS TRUE;

  IF p_order_id IS NOT NULL THEN
    SELECT jsonb_build_object('kind','ORDER','orderId',o.id,'projectId',o.project_id,'reference','PV-'||upper(left(o.id::text,8)),
      'createdAt',o.created_at,'status',o.status,'updatedAt',o.updated_at,'buyerName',o.buyer_name,'buyerTradeName',o.buyer_trade_name,
      'documentNumber',o.document_number,'phone',o.phone,'email',o.email,'stage',o.stage,
      'negotiatedTotal',o.negotiated_total,'spacesSubtotal',o.spaces_subtotal,'feeAdmin',o.fee_admin,'feePpci',o.fee_ppci,
      'feeCleaning',o.fee_cleaning_license,'feesTotal',o.fees_total,'paymentMethod',o.payment_method,
      'pixDiscountRate',o.pix_discount_rate,'pixDiscountAmount',o.pix_discount_amount,
      'installmentCount',o.installment_count,'firstDueDate',o.first_due_date,'officialAreaTotal',o.official_area_total)
    INTO v_header FROM public.lot_sale_orders o WHERE o.id = p_order_id;
    SELECT coalesce(jsonb_agg(jsonb_build_object('itemId',i.id,'saleId',i.sale_id,'lotId',i.lot_id,'entityId',l.entity_id,'publicIdentifier',i.public_identifier,
      'lotNumber',l.lot_number,'displayName',coalesce(i.display_name_snapshot,l.display_name),'areaSnapshot',i.official_area_snapshot,
      'commercialUnit',i.commercial_unit,'unitQuantity',i.unit_quantity_snapshot,
      'structureIdentifier',i.structure_identifier_snapshot,'structureName',i.structure_name_snapshot,'itemTotal',i.item_total,
      'pricingStage',i.pricing_stage,'contractState',i.contract_state,'signedAt',i.signed_at,'cancelledAt',i.cancelled_at,'lotStatus',l.status)
      ORDER BY i.public_identifier, i.created_at), '[]'::jsonb), array_agg(i.lot_id),
      array_agg(i.lot_id) FILTER(WHERE i.contract_state<>'CANCELLED'), array_agg(i.sale_id),
      array_agg(i.sale_id) FILTER(WHERE i.contract_state<>'CANCELLED')
    INTO v_items, v_lots, v_active_lots, v_sales, v_active_sales FROM public.lot_sale_order_items i JOIN public.commercial_lots l ON l.id = i.lot_id WHERE i.order_id = p_order_id;
    SELECT coalesce(jsonb_agg(jsonb_build_object('number',n.installment_number,'dueDate',n.due_date,'amount',n.amount,
      'paymentStatus',n.payment_status,'paidAt',n.paid_at) ORDER BY n.installment_number), '[]'::jsonb)
    INTO v_inst FROM public.lot_sale_installments n WHERE n.order_id = p_order_id;
  ELSE
    SELECT jsonb_build_object('kind','LEGACY','saleId',s.id,'projectId',l.project_id,'reference','LG-'||upper(left(s.id::text,8)),
      'createdAt',s.created_at,'status',s.status,'buyerName',s.buyer_name,'buyerTradeName',s.buyer_trade_name,
      'documentNumber',s.document_number,'negotiatedTotal',s.negotiated_value,'paymentStatus',s.payment_status,
      'saleDate',s.sale_date,'contractNumber',s.contract_number),
      jsonb_build_array(jsonb_build_object('itemId',NULL,'lotId',l.id,'entityId',l.entity_id,'publicIdentifier',l.public_identifier,
      'lotNumber',l.lot_number,'displayName',l.display_name,'areaSnapshot',l.official_area_sqm,'itemTotal',s.negotiated_value,
      'contractState','LEGACY_UNVERIFIED','lotStatus',l.status)), ARRAY[l.id]
    INTO v_header, v_items, v_lots FROM public.lot_sales s JOIN public.commercial_lots l ON l.id = s.lot_id WHERE s.id = p_sale_id;
    v_active_lots := v_lots;
    v_sales := ARRAY[p_sale_id];
    v_active_sales := v_sales;
  END IF;

  IF v_docs THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('contractId',c.id,'scope',c.scope,'contractNumber',c.contract_number,
      'activeVersion',c.active_version,'createdAt',c.created_at,'createdBy',c.created_by,'createdByName',profile.full_name,
      'saleId',c.sale_id,'orderId',c.order_id,'isActive',c.is_active,
      'lotIds', CASE WHEN c.scope='LOT' THEN
        CASE WHEN c.is_active AND c.lot_id=ANY(v_active_lots) AND (c.sale_id IS NULL OR c.sale_id=ANY(v_active_sales))
          THEN jsonb_build_array(c.lot_id) ELSE '[]'::jsonb END
        ELSE CASE WHEN c.is_active THEN (SELECT coalesce(jsonb_agg(cl.lot_id),'[]'::jsonb) FROM public.lot_contract_lots cl
          WHERE cl.contract_id=c.id AND cl.removed_at IS NULL AND (cl.lot_id=ANY(v_active_lots) OR EXISTS (
    SELECT 1 FROM public.commercial_package_order_components pc JOIN public.lot_sale_order_items pi ON pi.id=pc.order_item_id
    WHERE pi.order_id=p_order_id AND pi.contract_state<>'CANCELLED' AND pc.component_lot_id=cl.lot_id))) ELSE '[]'::jsonb END END,
      'historicalLotIds', CASE WHEN c.scope='LOT' THEN jsonb_build_array(c.lot_id)
        ELSE (SELECT coalesce(jsonb_agg(cl.lot_id),'[]'::jsonb) FROM public.lot_contract_lots cl WHERE cl.contract_id=c.id) END,
      'versions', public.commercial_contract_versions_json(c)) ORDER BY c.created_at, c.id), '[]'::jsonb)
    INTO v_contracts FROM public.lot_contracts c
    LEFT JOIN public.profiles profile ON profile.user_id = c.created_by
    WHERE (c.scope='LOT' AND c.lot_id=ANY(v_lots)
        AND ((c.sale_id IS NULL AND c.is_active) OR c.sale_id=ANY(v_sales)))
      OR (p_order_id IS NOT NULL AND c.scope='ORDER_ITEMS' AND c.order_id=p_order_id);
  END IF;
  RETURN jsonb_build_object('header',v_header,'items',v_items,'installments',v_inst,'contracts',v_contracts,'documentsAccessible',v_docs);
END $function$;

CREATE OR REPLACE FUNCTION public.get_food_point_sale_snapshot(p_lot_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_org uuid;
  v_lot_id uuid;
  v_sales boolean;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT p.org_id, coalesce(l.commercial_package_principal_lot_id, l.id) INTO v_org, v_lot_id FROM public.commercial_lots l
  JOIN public.map_projects p ON p.id = l.project_id
  WHERE l.id = p_lot_id AND l.commercial_unit IN ('FOOD_POINT', 'FIXED_PACKAGE') AND l.archived_at IS NULL;
  v_sales := public.map_has_explicit_capability(v_org, 'map.manage_sales') IS TRUE;
  IF v_org IS NULL OR NOT (v_sales OR public.can_view_commercial_map(v_org) IS TRUE
    OR public.map_has_explicit_capability(v_org, 'map.manage_contracts') IS TRUE) THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
  END IF;
  SELECT jsonb_build_object('signatureState', coalesce(i.contract_state, 'LEGACY_UNVERIFIED'),
    'negotiatedValue', CASE WHEN v_sales THEN s.negotiated_value END,
    'orderFees', CASE WHEN v_sales THEN o.fees_total END,
    'orderTotal', CASE WHEN v_sales THEN o.negotiated_total END,
    'orderSpaces', CASE WHEN v_sales THEN o.spaces_subtotal END,
    'pixDiscountRate', CASE WHEN v_sales THEN o.pix_discount_rate END,
    'pixDiscountAmount', CASE WHEN v_sales THEN o.pix_discount_amount END)
  INTO v_result FROM public.lot_sales s
  LEFT JOIN public.lot_sale_order_items i ON i.sale_id = s.id AND i.lot_id = s.lot_id AND i.contract_state <> 'CANCELLED'
  LEFT JOIN public.lot_sale_orders o ON o.id = i.order_id
  WHERE s.lot_id = v_lot_id AND s.status IN ('OPEN', 'CONFIRMED') ORDER BY s.created_at DESC LIMIT 1;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public._commercial_sales_projection(p_project uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o record; i record; v_reason text; components bigint[]; signed boolean[]; amounts bigint[];
  v_principal bigint; v_fees bigint; v_total bigint; v_known bigint; v_all_signed boolean;
  v_rows jsonb[]:=ARRAY[]::jsonb[];v_orders jsonb[]:=ARRAY[]::jsonb[]; v_inst jsonb; v_matrix jsonb; v_idx integer;
  v_p bigint; v_f bigint; v_c bigint; v_duplicate boolean;
  v_pix boolean; v_net bigint; v_net_fees bigint; v_missing_allocation boolean;
BEGIN
  FOR o IN SELECT * FROM public.lot_sale_orders WHERE project_id=p_project AND status='CONFIRMED' ORDER BY id LOOP
    v_reason:=NULL; v_pix:=o.pix_discount_rate=10;
    SELECT array_agg(round(it.item_total*100)::bigint ORDER BY it.id),
      array_agg(coalesce(it.contract_state='SIGNED' AND s.status='CONFIRMED' AND l.status='SOLD'
        AND l.archived_at IS NULL AND s.lot_id=it.lot_id,false) ORDER BY it.id),
      coalesce(sum(round(it.item_total*100)),0)::bigint,
      bool_and(it.contract_state='SIGNED'),
      coalesce(sum(round(coalesce(s.pix_net_amount, s.negotiated_value)*100))
        FILTER(WHERE it.contract_state='SIGNED' AND s.status='CONFIRMED'
        AND s.lot_id=it.lot_id AND l.status='SOLD' AND l.archived_at IS NULL),0)::bigint,
      bool_or(it.contract_state='SIGNED' AND (s.id IS NULL OR s.lot_id<>it.lot_id OR s.status<>'CONFIRMED'
        OR (SELECT count(*) FROM public.lot_sales ds WHERE ds.lot_id=it.lot_id AND ds.status='CONFIRMED')<>1
        OR s.negotiated_value IS DISTINCT FROM it.item_total OR l.project_id<>p_project OR l.status<>'SOLD' OR l.archived_at IS NOT NULL))
      INTO components,signed,v_principal,v_all_signed,v_known,v_duplicate
    FROM public.lot_sale_order_items it LEFT JOIN public.lot_sales s ON s.id=it.sale_id
      JOIN public.commercial_lots l ON l.id=it.lot_id
    WHERE it.order_id=o.id AND it.contract_state<>'CANCELLED';
    v_fees:=round(coalesce(o.fees_total,0)*100)::bigint;v_total:=round(o.negotiated_total*100)::bigint;
    IF components IS NULL THEN v_reason:='NO_ACTIVE_ITEMS';
    ELSIF v_duplicate OR EXISTS(SELECT 1 FROM public.lot_sale_order_items a JOIN public.lot_sale_order_items b
       ON a.sale_id=b.sale_id AND a.id<>b.id WHERE a.order_id=o.id AND a.contract_state<>'CANCELLED' AND b.contract_state<>'CANCELLED')
       THEN v_reason:='ITEM_SALE_MISMATCH';
    ELSIF v_principal IS DISTINCT FROM round(o.spaces_subtotal*100)::bigint
      OR v_principal+v_fees-round(o.pix_discount_amount*100)::bigint<>v_total
      OR v_fees<>round((o.fee_admin+o.fee_ppci+o.fee_cleaning_license)*100)::bigint OR v_total<=0
      THEN v_reason:='COMPONENT_TOTAL_MISMATCH'; END IF;
    SELECT array_agg(round(amount*100)::bigint ORDER BY installment_number,id),
      coalesce(jsonb_agg(jsonb_build_object('id',id,'number',installment_number,'dueDate',due_date,
        'status',payment_status,'paidAt',paid_at) ORDER BY installment_number,id),'[]') INTO amounts,v_inst
      FROM public.lot_sale_installments WHERE order_id=o.id AND payment_status<>'CANCELLED';
    IF v_reason IS NULL AND (amounts IS NULL OR (v_pix AND cardinality(amounts)<>1)
      OR (SELECT sum(x) FROM unnest(amounts)x)<>v_total) THEN v_reason:='SCHEDULE_TOTAL_MISMATCH'; END IF;
    IF v_reason IS NULL AND EXISTS(SELECT 1 FROM public.lot_sale_installments WHERE order_id=o.id
        AND payment_status='PENDING' AND paid_at IS NOT NULL) THEN v_reason:='PAYMENT_STATE_MISMATCH'; END IF;
    IF v_pix THEN
      v_fees:=round((o.fees_total-round(o.fees_total/10,2))*100)::bigint;
      SELECT coalesce(sum(round(s.pix_net_amount*100)),0)::bigint,
        coalesce(sum(round(s.pix_net_fee*100)),0)::bigint,
        bool_or(s.pix_net_amount IS NULL OR s.pix_net_fee IS NULL),
        coalesce(sum(round(s.pix_net_fee*100)) FILTER(WHERE it.contract_state='SIGNED' AND s.status='CONFIRMED'
          AND s.lot_id=it.lot_id AND l.status='SOLD' AND l.archived_at IS NULL),0)::bigint
      INTO v_net,v_net_fees,v_missing_allocation,v_f
      FROM public.lot_sale_order_items it LEFT JOIN public.lot_sales s ON s.id=it.sale_id
        JOIN public.commercial_lots l ON l.id=it.lot_id
      WHERE it.order_id=o.id AND it.contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED');
      IF v_reason IS NULL AND (v_missing_allocation OR v_net<>v_total OR v_net_fees<>v_fees) THEN
        v_reason:='COMPONENT_TOTAL_MISMATCH';
      END IF;
    END IF;
    v_orders:=array_append(v_orders,jsonb_build_object('orderId',o.id,'confirmedCents',v_known::text,
      'reason',v_reason,'partial',NOT coalesce(v_all_signed,false),'feesCents',v_fees::text,
      'feesIncluded',v_reason IS NULL AND coalesce(v_all_signed,false)));
    IF v_reason IS NOT NULL THEN CONTINUE; END IF;
    IF v_pix THEN
      IF v_known>0 THEN v_rows:=array_append(v_rows,(v_inst->0)||jsonb_build_object(
        'orderId',o.id,'reference','Venda '||upper(left(o.id::text,8)), 'method',o.payment_method,
        'principalCents',(v_known-v_f)::text,'feesCents',v_f::text,'chargeCents',v_known::text,
        'dashboardCents',v_known::text,'analytic',NOT coalesce(v_all_signed,false))); END IF;
      CONTINUE;
    END IF;
    components:=components||v_fees;
    SELECT jsonb_agg(to_jsonb(m)) INTO v_matrix FROM public._commercial_cent_matrix(amounts,components)m;
    FOR v_idx IN 1..jsonb_array_length(v_inst) LOOP
      SELECT coalesce(sum((m->>'cents')::bigint) FILTER(WHERE (m->>'component_n')::int<cardinality(components)
          AND signed[(m->>'component_n')::int]),0)::bigint,
        coalesce(sum((m->>'cents')::bigint) FILTER(WHERE (m->>'component_n')::int=cardinality(components)
          AND v_all_signed),0)::bigint INTO v_p,v_f
      FROM jsonb_array_elements(v_matrix)m WHERE (m->>'row_n')::int=v_idx;
      v_c:=v_p+v_f;
      IF v_c>0 THEN v_rows:=array_append(v_rows,(v_inst->(v_idx-1))||jsonb_build_object(
        'orderId',o.id,'reference','Venda '||upper(left(o.id::text,8)), 'method',o.payment_method,
        'principalCents',v_p::text,'feesCents',v_f::text,'chargeCents',v_c::text,
        'analytic',NOT coalesce(v_all_signed,false))); END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('orders',to_jsonb(v_orders),'rows',to_jsonb(v_rows));
END $$;

CREATE OR REPLACE FUNCTION public.commercial_sales_analytics_summary(p_project_id uuid,
 p_reference_date date DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v jsonb; v_months jsonb; v_signature jsonb; v_known bigint;v_covered bigint;v_fees bigint;
 v_orders jsonb;v_receipts jsonb;
BEGIN
 PERFORM public._commercial_analytics_access(p_project_id);
 IF p_reference_date IS NULL THEN RAISE EXCEPTION 'REFERENCE_DATE_REQUIRED'; END IF;
 v:=public._commercial_sales_projection(p_project_id);
 -- Exactly the same known negotiated-lot basis as the map snapshot (one active sale per lot).
 SELECT coalesce(sum(round(coalesce(s.pix_net_amount,s.negotiated_value)*100)),0)::bigint INTO v_known
 FROM public.commercial_lots l JOIN public.lot_sales s ON s.lot_id=l.id AND s.status='CONFIRMED'
 WHERE l.project_id=p_project_id AND l.status='SOLD' AND l.archived_at IS NULL
 AND (SELECT count(*) FROM public.lot_sales x WHERE x.lot_id=l.id AND x.status='CONFIRMED')=1;
 SELECT coalesce(sum(coalesce(r->>'dashboardCents',r->>'principalCents')::bigint),0),
   coalesce(sum((r->>'feesCents')::bigint),0)
 INTO v_covered,v_fees FROM jsonb_array_elements(v->'rows')r;
 WITH rows AS MATERIALIZED(SELECT r, date_trunc('month',(r->>'dueDate')::date)::date AS month FROM jsonb_array_elements(v->'rows')r),
 months AS(SELECT d::date AS month FROM generate_series(date '2026-12-01',date '2028-04-01',interval '1 month')d UNION SELECT month FROM rows)
 SELECT jsonb_agg(jsonb_build_object('month',m.month,'installments',x.n,'analyticInstallments',x.analytic,
   'principal',x.principal,'charge',x.charge) ORDER BY m.month) INTO v_months
 FROM months m CROSS JOIN LATERAL(
  SELECT count(r)::int n,count(r) FILTER(WHERE (r->>'analytic')::boolean)::int analytic,
   jsonb_build_object('scheduledCents',coalesce(sum((r->>'principalCents')::bigint),0)::text,
    'paidCents',coalesce(sum((r->>'principalCents')::bigint) FILTER(WHERE r->>'status'='PAID'),0)::text,
    'outstandingCents',coalesce(sum((r->>'principalCents')::bigint) FILTER(WHERE r->>'status'='PENDING'),0)::text,
    'overdueCents',coalesce(sum((r->>'principalCents')::bigint) FILTER(WHERE r->>'status'='PENDING' AND (r->>'dueDate')::date<p_reference_date),0)::text) principal,
   jsonb_build_object('scheduledCents',coalesce(sum((r->>'chargeCents')::bigint),0)::text,
    'paidCents',coalesce(sum((r->>'chargeCents')::bigint) FILTER(WHERE r->>'status'='PAID'),0)::text,
    'outstandingCents',coalesce(sum((r->>'chargeCents')::bigint) FILTER(WHERE r->>'status'='PENDING'),0)::text,
    'overdueCents',coalesce(sum((r->>'chargeCents')::bigint) FILTER(WHERE r->>'status'='PENDING' AND (r->>'dueDate')::date<p_reference_date),0)::text) charge
  FROM rows WHERE month=m.month)x;
 SELECT jsonb_build_object('count',count(*) FILTER(WHERE exclusion IS NULL),
  'averageSeconds',avg(seconds) FILTER(WHERE exclusion IS NULL)::text,
  'exclusions',coalesce((SELECT jsonb_object_agg(exclusion,n) FROM(SELECT exclusion,count(*) n FROM public._commercial_signature_rows(p_project_id) WHERE exclusion IS NOT NULL GROUP BY exclusion)t),'{}'))
 INTO v_signature FROM public._commercial_signature_rows(p_project_id);
 SELECT coalesce(jsonb_agg(o),'[]') INTO v_orders FROM jsonb_array_elements(v->'orders')o WHERE (o->>'confirmedCents')::bigint>0 AND (o->>'reason' IS NOT NULL OR (o->>'partial')::boolean);
 SELECT coalesce(jsonb_agg(jsonb_build_object('month',month,'principalCents',principal::text,'chargeCents',charge::text)),'[]') INTO v_receipts
 FROM(SELECT date_trunc('month',(r->>'paidAt')::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date AS month,
 sum((r->>'principalCents')::bigint) principal,sum((r->>'chargeCents')::bigint) charge FROM jsonb_array_elements(v->'rows')r
 WHERE r->>'status'='PAID' AND r->>'paidAt' IS NOT NULL GROUP BY 1)t;
 RETURN jsonb_build_object('projectId',p_project_id,'generation',public.commercial_map_revision(p_project_id),
 'referenceDate',p_reference_date,'generatedAt',statement_timestamp(),'months',v_months,'signature',v_signature,
 'reconciliation',jsonb_build_object('confirmedCents',v_known::text,'coveredCents',v_covered::text,
  'undistributedCents',(v_known-v_covered)::text,'includedFeesCents',v_fees::text,
  'excludedFeesCents',(coalesce((SELECT sum((o->>'feesCents')::bigint) FROM jsonb_array_elements(v->'orders')o),0)-v_fees)::text,
  'undistributedOrders',(SELECT count(*) FROM jsonb_array_elements(v->'orders')o WHERE o->>'reason' IS NOT NULL AND (o->>'confirmedCents')::bigint>0),
  'unknownSaleValues',(SELECT count(*) FROM public.commercial_lots l WHERE l.project_id=p_project_id AND l.status='SOLD' AND l.archived_at IS NULL AND
    (SELECT count(*) FROM public.lot_sales s WHERE s.lot_id=l.id AND s.status='CONFIRMED' AND s.negotiated_value IS NOT NULL)<>1),
  'paidWithoutDate',(SELECT count(*) FROM jsonb_array_elements(v->'rows')r WHERE r->>'status'='PAID' AND r->>'paidAt' IS NULL)),
 'issues',v_orders,'receiptsByOccurrence',v_receipts,'settlementModel','INSTALLMENT_FULL_STATUS');
END $$;

CREATE OR REPLACE FUNCTION public._financial_scenario_commercial(project uuid)
RETURNS TABLE(category text,source text,origin_id uuid,stage text,principal bigint,fees bigint,issue text,changed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 WITH classification AS MATERIALIZED(SELECT * FROM public._financial_scenario_lots(project)),
 items AS MATERIALIZED(
 SELECT i.id,i.order_id,i.lot_id,i.contract_state,c.category,c.issue classification_issue,o.updated_at,
  round(i.item_total*100)::bigint gross_p, o.pix_discount_rate=10 AS pix,
  round(CASE WHEN o.pix_discount_rate=10 THEN (s.pix_net_amount-s.pix_net_fee)*100 ELSE i.item_total*100 END)::bigint p,
  round(s.pix_net_fee*100)::bigint net_fee,
  round((o.fees_total-CASE WHEN o.pix_discount_rate=10 THEN round(o.fees_total/10,2) ELSE 0 END)*100)::bigint f,
  CASE WHEN i.contract_state='LEGACY_UNVERIFIED' THEN 'LEGACY_UNVERIFIED'
   WHEN i.item_total IS NULL OR s.negotiated_value IS NULL
    OR (o.pix_discount_rate=10 AND (s.pix_net_amount IS NULL OR s.pix_net_fee IS NULL)) THEN 'VALUE_UNPROVEN'
   WHEN l.archived_at IS NOT NULL OR s.lot_id IS DISTINCT FROM i.lot_id OR s.negotiated_value IS DISTINCT FROM i.item_total
    OR NOT ((i.contract_state='SIGNED' AND s.status='CONFIRMED' AND l.status='SOLD') OR (i.contract_state='PENDING_SIGNATURE' AND s.status='OPEN' AND l.status='SALE_OPEN'))
    OR (SELECT count(*) FROM public.lot_sales x WHERE x.lot_id=i.lot_id AND x.status IN ('OPEN','CONFIRMED'))<>1
    OR (SELECT count(*) FROM public.lot_sale_order_items x WHERE x.sale_id=i.sale_id AND x.contract_state<>'CANCELLED')<>1
    THEN 'SALE_ITEM_MISMATCH' WHEN i.item_total<0 THEN 'VALUE_INVALID' END invalid,
  round(o.spaces_subtotal*100)::bigint order_principal,round(o.negotiated_total*100)::bigint order_total,
  round(o.fees_total*100)::bigint=round((o.fee_admin+o.fee_ppci+o.fee_cleaning_license)*100)::bigint AS source_fees_match
 FROM public.lot_sale_order_items i JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=project AND o.status='CONFIRMED'
 JOIN public.commercial_lots l ON l.id=i.lot_id AND l.project_id=project LEFT JOIN public.lot_sales s ON s.id=i.sale_id
 LEFT JOIN classification c ON c.lot_id=i.lot_id WHERE i.contract_state<>'CANCELLED'),
 margins AS(SELECT order_id,sum(p) total,sum(gross_p) gross_total,sum(net_fee) net_fees,bool_and(invalid IS NULL) valid FROM items GROUP BY order_id),
 parts AS(SELECT i.*,m.total,
  coalesce(m.valid AND m.gross_total>0 AND m.gross_total=order_principal AND m.total+f=order_total
    AND source_fees_match AND f>=0 AND (NOT pix OR m.net_fees=f),false) fee_valid,
  CASE WHEN NOT pix AND m.total>0 AND f>=0 THEN floor(f::numeric*p/m.total)::bigint ELSE 0 END fee_floor,
  row_number() OVER(PARTITION BY i.order_id ORDER BY i.id) rn FROM items i JOIN margins m USING(order_id)),
 allocated AS(SELECT *,CASE WHEN NOT fee_valid THEN 0 WHEN pix THEN net_fee
  ELSE fee_floor+CASE WHEN rn<=f-sum(fee_floor) OVER(PARTITION BY order_id) THEN 1 ELSE 0 END END fee_share FROM parts)
 SELECT category,'commercial',id,CASE WHEN contract_state='SIGNED' THEN 'confirmed' ELSE 'pending' END,
  CASE WHEN invalid IS NULL THEN p ELSE 0 END,fee_share,coalesce(invalid,classification_issue,CASE WHEN category IS NULL THEN 'UNCLASSIFIED' END),updated_at FROM allocated
 UNION ALL SELECT NULL,'commercial_fees',order_id,'pending',0,max(f),'FEES_TO_RECONCILE',max(updated_at) FROM allocated WHERE NOT fee_valid GROUP BY order_id HAVING max(f)<>0
 UNION ALL SELECT c.category,'commercial_legacy',s.id,'pending',0,0,'VALUE_UNPROVEN',s.created_at
 FROM public.lot_sales s JOIN public.commercial_lots l ON l.id=s.lot_id AND l.project_id=project
 LEFT JOIN classification c ON c.lot_id=l.id WHERE s.status IN ('OPEN','CONFIRMED') AND NOT EXISTS(SELECT 1 FROM public.lot_sale_order_items i WHERE i.sale_id=s.id)
$$;

NOTIFY pgrst, 'reload schema';
$migration_20261202220000$;
  -- The canonical file wraps the statements above in its own transaction markers;
  -- the runner already supplies the transaction, so only the statements are executed.
  source constant text := 'BEGIN' || ';' || chr(10) || body || chr(10) || 'COMMIT' || ';' || chr(10);
  expected_sha constant text := 'efd2d0720de4ce4344f1c617375c72fc804f5f301794c6c43c9366edba4eda62';
  previous text[];
  detail text;
BEGIN
  IF encode(sha256(convert_to(source, 'UTF8')), 'hex') <> expected_sha THEN
    SELECT string_agg(left(md5(chunk), 6), ',' ORDER BY g) INTO detail
    FROM (SELECT (n - 1) / 40 AS g, string_agg(line, chr(10) ORDER BY n) AS chunk
          FROM regexp_split_to_table(source, chr(10)) WITH ORDINALITY AS t(line, n) GROUP BY 1) c;
    RAISE EXCEPTION 'MIGRATION_SOURCE_SHA_MISMATCH 20261202220000 len=% chunks=%', octet_length(convert_to(source, 'UTF8')), detail;
  END IF;
  SELECT statements INTO previous FROM supabase_migrations.schema_migrations WHERE version = '20261202220000';
  IF FOUND THEN
    IF previous IS DISTINCT FROM ARRAY[source] THEN
      RAISE EXCEPTION 'MIGRATION_SOURCE_CONFLICT 20261202220000';
    END IF;
    RETURN;
  END IF;
  EXECUTE body;
  INSERT INTO supabase_migrations.schema_migrations(version, name, statements, created_by, idempotency_key)
  VALUES ('20261202220000', 'commercial_pix_discount', ARRAY[source],
          'Lovable; sha256=' || expected_sha, 'fenasoja-20261202220000');
END $deploy$;