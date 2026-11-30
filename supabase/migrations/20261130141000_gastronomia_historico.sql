BEGIN;

-- Paginate the authorized audit projection at its source. Never expose the commercial
-- log payload, contract filenames, payment details or buyer snapshots to Gastronomia.
CREATE FUNCTION public.gastro_catalog_activity(p_project uuid,p_from date,p_to date,p_supplier uuid DEFAULT NULL,
  p_lot uuid DEFAULT NULL,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid; since timestamptz; until_at timestamptz;
BEGIN
  org:=public.gastro_assert_project(p_project);
  IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_offset<0 OR p_limit NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Consulta inválida';
  END IF;
  since:=p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';
  until_at:=(p_to+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  RETURN coalesce((WITH targets AS MATERIALIZED (
    SELECT p.id point_id, t.commercial_lot,p.order_id,p.commercial_operator_id
    FROM gastro_private.points p JOIN public.commercial_lots child ON child.id=p.id AND child.project_id=p.project_id
    CROSS JOIN LATERAL (SELECT child.id AS commercial_lot UNION ALL
      SELECT child.commercial_package_principal_lot_id WHERE p.package_role='COMPONENT' AND child.commercial_package_principal_lot_id IS NOT NULL) t
    WHERE p.project_id=p_project AND (p_lot IS NULL OR p.id=p_lot)
  ), events AS (
    SELECT h.id::text,h.kind,h.at,h.actor_id,h.supplier_id,h.lot_id,h.payload->>'starts_on' starts_on,
      h.payload->>'ends_on' ends_on, 'Gastronomia'::text AS source
    FROM public.gastro_catalog_history h WHERE h.project_id=p_project AND h.at>=since AND h.at<until_at
      AND (p_supplier IS NULL OR h.supplier_id=p_supplier) AND (p_lot IS NULL OR h.lot_id=p_lot)
    UNION ALL
    SELECT a.id::text||'/'||t.point_id::text,a.action,a.created_at,a.actor_user_id,
      CASE WHEN associated.same_order THEN t.commercial_operator_id END,t.point_id,NULL,NULL,
      CASE WHEN t.commercial_lot<>t.point_id THEN 'Mapa Comercial · locação do conjunto' ELSE 'Mapa Comercial' END
    FROM targets t JOIN public.map_activity_logs a ON a.project_id=p_project AND a.lot_id=t.commercial_lot
    CROSS JOIN LATERAL (
      SELECT (t.order_id IS NOT NULL AND (t.order_id::text=coalesce(a.after_state->>'sale_order_id',a.after_state->>'order_id')
        OR EXISTS(SELECT FROM public.lot_sale_order_items i WHERE i.order_id=t.order_id AND i.lot_id=t.commercial_lot
          AND i.sale_id::text=a.after_state->>'sale_id'))) AS same_order
    ) associated
    WHERE a.created_at>=since AND a.created_at<until_at AND a.action IN (
      'LOT_SALE_OPEN','LOT_SALE_CONFIRMED','LOT_SOLD','LOT_SALE_CANCELLED','LOT_SALE_REVERTED',
      'SALE_EXHIBITOR_EDITED','CONTRACT_UPLOADED','LOT_STATUS_CHANGED','price_override_set')
      AND (p_supplier IS NULL OR (t.commercial_operator_id=p_supplier AND associated.same_order))
  ), page AS (
    SELECT * FROM events ORDER BY at DESC,id LIMIT p_limit OFFSET p_offset
  )
  SELECT jsonb_agg(to_jsonb(page)||jsonb_build_object('actor',coalesce(nullif(m.nome_exibicao,''),p.full_name,page.actor_id::text,'Autor não registrado')) ORDER BY page.at DESC,page.id)
  FROM page LEFT JOIN public.org_members m ON m.org_id=org AND m.user_id=page.actor_id
  LEFT JOIN public.profiles p ON p.user_id=page.actor_id),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.gastro_catalog_activity(uuid,date,date,uuid,uuid,int,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_catalog_activity(uuid,date,date,uuid,uuid,int,int) TO authenticated;

CREATE OR REPLACE FUNCTION public.gastro_catalog_changes(p_project uuid,p_from date,p_to date,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
  SELECT public.gastro_catalog_activity(p_project,p_from,p_to,NULL,NULL,p_offset,p_limit);
$$;
COMMIT;
