-- Lifecycle of individual contracts. Keep the eligibility view and its RLS intact.
-- Called only by authorized SECURITY DEFINER RPCs, including while holding the lot lock.
CREATE OR REPLACE FUNCTION public.contract_signed_space_sale(p_lot public.commercial_lots)
RETURNS uuid LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT s.id FROM public.lot_sales s
  WHERE p_lot.commercial_unit='SQUARE_METER' AND p_lot.status='SOLD'
    AND p_lot.archived_at IS NULL AND p_lot.cession_id IS NULL AND p_lot.commercial_package_role IS NULL
    AND s.lot_id=p_lot.id AND s.status='CONFIRMED'
    AND (NOT EXISTS (SELECT 1 FROM public.lot_sale_order_items i WHERE i.sale_id=s.id)
      OR EXISTS (SELECT 1 FROM public.lot_sale_order_items i
        JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=p_lot.project_id AND o.status='CONFIRMED'
        WHERE i.sale_id=s.id AND i.lot_id=s.lot_id AND i.contract_state IN ('SIGNED','LEGACY_UNVERIFIED')));
$$;
REVOKE ALL ON FUNCTION public.contract_signed_space_sale(public.commercial_lots) FROM PUBLIC, anon, authenticated;

-- Existing AFTER UPDATE trigger covers direct reversals as well as food points.
CREATE OR REPLACE FUNCTION public.retire_food_point_contracts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.lot_contracts c SET sale_id=NEW.id, is_active=false, updated_at=now()
    WHERE c.lot_id=NEW.lot_id AND c.scope='LOT' AND c.is_active
      AND coalesce(c.sale_id,public.contract_sale_at_upload(c))=NEW.id;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.register_lot_contract_version(p_lot_id uuid, p_storage_path text, p_original_name text, p_mime_type text, p_file_size bigint, p_contract_number text, p_expected_sale_id uuid, p_contract_id uuid, p_expected_version integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_lot public.commercial_lots%ROWTYPE; v_org_id uuid; v_contract_id uuid; v_version integer; v_version_id uuid; v_sale_id uuid; v_before jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT * INTO v_lot FROM public.commercial_lots WHERE id = p_lot_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LOT_NOT_FOUND'; END IF;
  SELECT org_id INTO v_org_id FROM public.map_projects WHERE id = v_lot.project_id;
  IF public.map_has_explicit_capability(v_org_id, 'map.manage_contracts') IS NOT TRUE THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;
  IF p_storage_path IS NULL OR p_storage_path NOT LIKE v_org_id::text || '/' || p_lot_id::text || '/%' THEN RAISE EXCEPTION 'INVALID_CONTRACT_STORAGE_PATH'; END IF;
  PERFORM public.lock_commercial_contract_upload(p_storage_path);
  IF p_mime_type IS NULL OR p_mime_type NOT IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    OR p_file_size IS NULL OR p_file_size <= 0 OR p_file_size > 15728640 THEN RAISE EXCEPTION 'INVALID_CONTRACT_FILE'; END IF;
  IF v_lot.commercial_unit = 'FOOD_POINT' THEN
    SELECT s.id INTO v_sale_id FROM public.lot_sales s WHERE s.lot_id = p_lot_id AND s.status IN ('OPEN','CONFIRMED');
    IF v_sale_id IS NULL THEN RAISE EXCEPTION 'SALE_NOT_FOUND'; END IF;
    IF p_expected_sale_id IS DISTINCT FROM v_sale_id THEN RAISE EXCEPTION 'SALE_CHANGED'; END IF;
    IF public.commercial_signed_food_point_sale(v_lot) IS DISTINCT FROM v_sale_id THEN RAISE EXCEPTION 'SALE_NOT_SIGNED'; END IF;
    UPDATE public.lot_contracts SET is_active = false, updated_at = now()
    WHERE lot_id = p_lot_id AND scope = 'LOT' AND is_active AND sale_id IS DISTINCT FROM v_sale_id;
  ELSIF v_lot.commercial_unit = 'SQUARE_METER' THEN
    v_sale_id := public.contract_signed_space_sale(v_lot);
    IF v_sale_id IS NULL THEN RAISE EXCEPTION 'SALE_NOT_SIGNED'; END IF;
    IF p_expected_sale_id IS DISTINCT FROM v_sale_id THEN RAISE EXCEPTION 'SALE_CHANGED'; END IF;
  ELSE
    RAISE EXCEPTION 'USE_COMMERCIAL_CHECKOUT';
  END IF;
  SELECT c.id, c.active_version, jsonb_build_object('contract_id', c.id, 'sale_id', c.sale_id,
    'version', c.active_version, 'contract_number', c.contract_number, 'original_name', v.original_name, 'version_id', v.id)
  INTO v_contract_id, v_version, v_before
  FROM public.lot_contracts c
  LEFT JOIN public.lot_contract_versions v ON v.contract_id = c.id AND v.version = c.active_version
  WHERE c.lot_id = p_lot_id AND c.scope = 'LOT' AND c.is_active FOR UPDATE OF c;
  IF FOUND AND v_lot.commercial_unit = 'SQUARE_METER' AND (
    p_contract_id IS DISTINCT FROM v_contract_id OR p_expected_version IS DISTINCT FROM v_version OR
    NOT EXISTS (SELECT 1 FROM public.lot_contracts d WHERE d.id=v_contract_id
      AND coalesce(d.sale_id,public.contract_sale_at_upload(d))=v_sale_id)
  ) THEN RAISE EXCEPTION 'CONTRACT_CHANGED'; END IF;
  IF (p_contract_id IS NOT NULL OR p_expected_version IS NOT NULL)
    AND (v_contract_id IS NULL OR v_contract_id IS DISTINCT FROM p_contract_id OR v_version IS DISTINCT FROM p_expected_version) THEN
    RAISE EXCEPTION 'CONTRACT_CHANGED';
  END IF;
  IF NOT FOUND THEN
    INSERT INTO public.lot_contracts (lot_id, contract_number, active_version, created_by, sale_id) VALUES (p_lot_id, nullif(trim(p_contract_number), ''), 1, auth.uid(), v_sale_id) RETURNING id, active_version INTO v_contract_id, v_version;
  ELSE
    v_version := v_version + 1;
    UPDATE public.lot_contract_versions SET superseded_at = now() WHERE contract_id = v_contract_id AND superseded_at IS NULL;
    UPDATE public.lot_contracts SET sale_id = v_sale_id, active_version = v_version, contract_number = coalesce(nullif(trim(p_contract_number), ''), contract_number), updated_at = now() WHERE id = v_contract_id;
  END IF;
  INSERT INTO public.lot_contract_versions (contract_id, version, storage_path, original_name, mime_type, file_size, uploaded_by, covered_lot_ids)
  VALUES (v_contract_id, v_version, p_storage_path, p_original_name, p_mime_type, p_file_size, auth.uid(), ARRAY[p_lot_id]) RETURNING id INTO v_version_id;
  INSERT INTO public.map_activity_logs (org_id, project_id, entity_id, lot_id, action, before_state, after_state, actor_user_id)
  SELECT v_org_id, v_lot.project_id, v_lot.entity_id, p_lot_id, CASE WHEN v_version = 1 THEN 'CONTRACT_UPLOADED' ELSE 'CONTRACT_REPLACED' END,
    v_before, jsonb_build_object('contract_id', v_contract_id, 'sale_id', v_sale_id, 'version', v_version,
      'version_id', v_version_id, 'contract_number', c.contract_number, 'original_name', p_original_name), auth.uid()
  FROM public.lot_contracts c WHERE c.id = v_contract_id;
  RETURN v_version_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_lot_contract_history(p_lot_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_lot public.commercial_lots%ROWTYPE;
  v_org uuid;
  v_sales boolean;
  v_docs boolean;
  v_sale_id uuid;
  v_signed_sale_id uuid;
  v_order_id uuid;
  v_contracts jsonb := '[]'::jsonb;
  v_history jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT l.* INTO v_lot FROM public.commercial_lots l WHERE l.id = p_lot_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LOT_NOT_FOUND'; END IF;
  SELECT p.org_id INTO v_org FROM public.map_projects p WHERE p.id = v_lot.project_id;
  v_sales := public.map_has_explicit_capability(v_org, 'map.manage_sales') IS TRUE;
  v_docs := public.map_has_explicit_capability(v_org, 'map.manage_contracts') IS TRUE;
  IF NOT (v_sales OR v_docs OR public.can_view_commercial_map(v_org) IS TRUE) THEN RAISE EXCEPTION 'MAP_PERMISSION_DENIED'; END IF;

  IF v_docs OR v_sales THEN
    SELECT s.id, i.order_id INTO v_sale_id, v_order_id FROM public.lot_sales s
    LEFT JOIN public.lot_sale_order_items i ON i.sale_id = s.id AND i.lot_id = s.lot_id AND i.contract_state <> 'CANCELLED'
    LEFT JOIN public.lot_sale_orders o ON o.id = i.order_id AND o.project_id = v_lot.project_id AND o.status = 'CONFIRMED'
    WHERE s.lot_id = p_lot_id AND s.status IN ('OPEN', 'CONFIRMED') AND (i.order_id IS NULL OR o.id IS NOT NULL)
    ORDER BY s.created_at DESC LIMIT 1;
  END IF;

  IF v_docs THEN
    v_signed_sale_id := CASE WHEN v_lot.commercial_unit='SQUARE_METER'
      THEN public.contract_signed_space_sale(v_lot) ELSE public.commercial_signed_food_point_sale(v_lot) END;
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'contractId', c.id, 'scope', c.scope, 'contractNumber', c.contract_number, 'activeVersion', c.active_version,
      'createdAt', c.created_at, 'createdBy', c.created_by, 'createdByName', profile.full_name,
      'saleId', c.sale_id, 'orderId', coalesce(c.order_id, originating_order.id), 'isCurrent', coverage.is_current,
      'coverageCount', CASE WHEN c.scope = 'LOT' THEN 1 ELSE (
        SELECT count(*) FROM public.lot_contract_lots covered
        JOIN public.lot_sale_order_items i ON i.order_id = o.id AND i.lot_id = covered.lot_id AND i.contract_state <> 'CANCELLED'
        JOIN public.commercial_lots l ON l.id = i.lot_id AND l.project_id = v_lot.project_id
        WHERE covered.contract_id = c.id AND covered.removed_at IS NULL
      ) END,
      'lotIds', CASE WHEN coverage.is_current THEN to_jsonb(ARRAY[p_lot_id]) ELSE '[]'::jsonb END,
      'historicalLotIds', to_jsonb(ARRAY[p_lot_id]),
      'versions', public.commercial_contract_versions_json(c, p_lot_id)
    ) ORDER BY coverage.is_current DESC, c.created_at DESC, c.id), '[]'::jsonb)
    INTO v_contracts
    FROM public.lot_contracts c
    LEFT JOIN public.profiles profile ON profile.user_id = c.created_by
    LEFT JOIN public.lot_contract_lots cl ON cl.contract_id = c.id AND cl.lot_id = p_lot_id
    LEFT JOIN public.lot_sale_orders o ON o.id = c.order_id AND o.project_id = v_lot.project_id
    LEFT JOIN public.lot_sale_order_items origin ON origin.sale_id = c.sale_id AND origin.lot_id = c.lot_id
    LEFT JOIN public.lot_sale_orders originating_order ON originating_order.id = origin.order_id AND originating_order.project_id = v_lot.project_id
    CROSS JOIN LATERAL (SELECT c.is_active AND coalesce(CASE WHEN c.scope = 'LOT'
      THEN v_sale_id IS NOT NULL AND CASE WHEN v_lot.commercial_unit = 'FOOD_POINT' THEN c.sale_id
        ELSE coalesce(c.sale_id, public.contract_sale_at_upload(c)) END = v_sale_id
      ELSE cl.removed_at IS NULL AND o.id = v_order_id AND v_sale_id IS NOT NULL END, false) AS is_current) coverage
    WHERE (c.scope = 'LOT' AND c.lot_id = p_lot_id) OR (c.scope = 'ORDER_ITEMS' AND o.id IS NOT NULL AND cl.lot_id = p_lot_id);
  END IF;

  IF v_sales OR v_docs THEN
    WITH activity AS (
      SELECT a.id, a.action, a.actor_user_id, a.created_at, a.before_state, a.after_state
      FROM public.map_activity_logs a
      WHERE a.project_id = v_lot.project_id AND a.org_id = v_org AND (
        (v_sales AND a.lot_id = p_lot_id AND a.action IN ('LOT_SALE_OPEN', 'LOT_SOLD', 'SALE_REGISTERED',
          'LOT_SALE_REGISTERED', 'LOT_SALE_CONFIRMED', 'LOT_SALE_CANCELLED', 'LOT_SALE_ITEM_ADDED', 'LOT_SALE_ITEM_REMOVED'))
        OR (v_docs AND public.commercial_contract_audit_action(a.action) AND (a.lot_id = p_lot_id
          OR (a.before_state->'lot_ids') ? p_lot_id::text OR (a.after_state->'lot_ids') ? p_lot_id::text))
      )
      UNION ALL
      SELECT r.id, 'LOT_SALE_ORDER_REVISED', r.actor_user_id, r.created_at, r.before_state,
        r.after_state || jsonb_build_object('sale_order_id', o.id, 'lots_before', r.before_state->'lots', 'lots_after', r.after_state->'lots',
          'total_before', r.before_state->'negotiated_total', 'total_after', r.after_state->'negotiated_total',
          'installments_before', r.before_state->'installment_count', 'installments_after', r.after_state->'installment_count')
      FROM public.lot_sale_order_revisions r
      JOIN public.lot_sale_orders o ON o.id = r.order_id AND o.project_id = v_lot.project_id
      WHERE v_sales AND EXISTS (SELECT 1 FROM public.lot_sale_order_items i WHERE i.order_id = o.id AND i.lot_id = p_lot_id)
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'lotId', p_lot_id, 'entityId', v_lot.entity_id,
      'action', a.action, 'actorUserId', a.actor_user_id, 'actorName', profile.full_name, 'createdAt', a.created_at,
      'beforeState', public.commercial_history_state(a.before_state, public.commercial_contract_audit_action(a.action)),
      'afterState', public.commercial_history_state(a.after_state, public.commercial_contract_audit_action(a.action)), 'reason', NULL
    ) ORDER BY a.created_at DESC, a.id), '[]'::jsonb)
    INTO v_history FROM activity a LEFT JOIN public.profiles profile ON profile.user_id = a.actor_user_id;
  END IF;

  RETURN jsonb_build_object('saleId', v_sale_id, 'orderId', v_order_id,
    'saleReference', CASE WHEN v_order_id IS NOT NULL THEN 'PV-' || upper(left(v_order_id::text, 8))
      WHEN v_sale_id IS NOT NULL THEN 'LG-' || upper(left(v_sale_id::text, 8)) END,
    'canUpload', v_docs AND v_signed_sale_id IS NOT NULL AND coalesce(v_sale_id = v_signed_sale_id, false), 'documentsAccessible', v_docs, 'canViewHistory', v_docs OR v_sales,
    'contracts', v_contracts, 'history', v_history);
END;
$function$;

-- Repair only provable historical coverage. Never touch versions, Storage or shared contracts.
WITH candidates AS MATERIALIZED (
  SELECT c.id, c.sale_id AS previous_sale_id, c.active_version, s.id AS sale_id,
    i.order_id, l.id AS lot_id, l.entity_id, l.project_id, p.org_id
  FROM public.commercial_lots l
  JOIN public.map_projects p ON p.id=l.project_id
  JOIN public.lot_contracts c ON c.lot_id=l.id AND c.scope='LOT' AND c.is_active
  JOIN public.lot_sales s ON s.id=coalesce(c.sale_id,public.contract_sale_at_upload(c))
    AND s.lot_id=l.id AND s.status='REVERTED'
  JOIN public.lot_sale_order_items i ON i.sale_id=s.id AND i.lot_id=l.id AND i.contract_state='CANCELLED'
  JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=l.project_id
  WHERE l.status='AVAILABLE' AND l.archived_at IS NULL AND l.cession_id IS NULL
    AND l.commercial_package_role IS NULL AND l.commercial_unit='SQUARE_METER'
    AND NOT EXISTS (SELECT FROM public.lot_sales a WHERE a.lot_id=l.id AND a.status IS DISTINCT FROM 'REVERTED')
    AND NOT EXISTS (SELECT FROM public.lot_sale_order_items a JOIN public.lot_sale_orders b ON b.id=a.order_id
      WHERE a.lot_id=l.id AND a.contract_state<>'CANCELLED' AND b.status='CONFIRMED')
  ORDER BY l.id FOR UPDATE OF l,c
), archived AS (
  UPDATE public.lot_contracts c SET sale_id=a.sale_id,is_active=false,updated_at=now()
  FROM candidates a WHERE c.id=a.id AND c.is_active
  RETURNING a.*
)
INSERT INTO public.map_activity_logs(org_id,project_id,entity_id,lot_id,action,before_state,after_state,reason)
SELECT org_id,project_id,entity_id,lot_id,'CONTRACT_METADATA_UPDATED',
  jsonb_build_object('contract_id',id,'is_active',true,'sale_id',previous_sale_id,'version',active_version),
  jsonb_build_object('contract_id',id,'is_active',false,'sale_id',sale_id,'order_id',order_id,
    'version',active_version,'migration','0053_commercial_contract_resale'),
  'Contrato arquivado após cancelamento da venda de origem'
FROM archived;
