DO $guard$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('supabase_migration_20261202233000'));
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202233000') THEN
    RAISE EXCEPTION 'MIGRATION_ALREADY_REGISTERED 20261202233000';
  END IF;
  IF (SELECT md5(btrim(p.prosrc, E'\n')) FROM pg_proc p
      WHERE p.oid = 'public.commercial_renewal_history(uuid)'::regprocedure)
     IS DISTINCT FROM '725e0854a41decd6f0533b5834979ebf' THEN
    RAISE EXCEPTION 'PRECONDITION_FAILED current function body differs';
  END IF;
END $guard$;

-- Extensão do relatório da Renovação de 2028. A etapa vem do pedido.
-- Dezembro só aparece quando houver movimento registrado na janela.
CREATE OR REPLACE FUNCTION public.commercial_renewal_history(p_project_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  first_day constant date := date '2026-10-01';
  previous_end constant date := date '2026-11-30';
  renewal_cutoff constant date := date '2026-12-15';
  tz constant text := 'America/Sao_Paulo';
  first_at constant timestamptz := first_day::timestamp AT TIME ZONE tz;
  end_at constant timestamptz := (renewal_cutoff + 1)::timestamp AT TIME ZONE tz;
  snapshot_at constant timestamptz := statement_timestamp();
  result jsonb;
BEGIN
  PERFORM public._commercial_analytics_access(p_project_id);
  IF p_project_id IS DISTINCT FROM '0538d132-34dd-4347-a33c-526edac7339c'::uuid THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED' USING ERRCODE='42501';
  END IF;

  WITH orders AS MATERIALIZED (
    SELECT o.id, o.created_at, o.reverted_at, o.exhibitor_id,
      public.commercial_buyer_display_name(o.buyer_trade_name,o.buyer_name) name
    FROM public.lot_sale_orders o
    WHERE o.project_id=p_project_id AND o.stage='RENOVACAO'
      AND o.status IN ('CONFIRMED','REVERTED') AND o.created_at<end_at AND o.created_at<=snapshot_at
  ), items AS MATERIALIZED (
    SELECT i.id, i.order_id, i.lot_id, i.sale_id, i.created_at, i.contract_state,
      i.cancelled_at, i.pricing_stage, s.created_at sale_at, s.reverted_at,
      coalesce(nullif(i.public_identifier,''),nullif(i.display_name_snapshot,'')) reference
    FROM orders o JOIN public.lot_sale_order_items i ON i.order_id=o.id
    JOIN public.commercial_lots l ON l.id=i.lot_id AND l.project_id=p_project_id
    LEFT JOIN public.lot_sales s ON s.id=i.sale_id AND s.lot_id=i.lot_id
    WHERE i.created_at<=snapshot_at
  ), dated_items AS MATERIALIZED (
    -- Same transactional evidence as the replay: original items were saved
    -- with their order/sale. Later additions need an explicit audit event.
    SELECT DISTINCT ON (i.order_id,i.lot_id) i.*
    FROM items i JOIN orders o ON o.id=i.order_id
    WHERE i.pricing_stage IS NOT DISTINCT FROM 'RENOVACAO' AND i.sale_at=i.created_at
      AND (i.created_at=o.created_at OR EXISTS (
        SELECT FROM public.map_activity_logs a WHERE a.project_id=p_project_id AND a.lot_id=i.lot_id
          AND a.action='LOT_SALE_ITEM_ADDED' AND a.created_at=i.created_at
          AND (a.after_state->>'sale_id'=i.sale_id::text OR a.after_state->>'sale_order_id'=o.id::text)
      ))
    ORDER BY i.order_id,i.lot_id,i.created_at,i.id
  ), completions AS MATERIALIZED (
    SELECT c.order_id,c.completed_at,c.item_ids
    FROM public.commercial_signature_completions c JOIN orders o ON o.id=c.order_id
    WHERE c.cycle=1 AND c.project_id=p_project_id
      AND c.completed_at>=o.created_at AND c.completed_at<=snapshot_at
  ), events AS (
    SELECT o.id AS order_id, o.created_at AS at,'sale' AS kind,
      ARRAY(SELECT DISTINCT reference FROM items i WHERE i.order_id=o.id AND reference IS NOT NULL
        AND i.pricing_stage='RENOVACAO' AND i.created_at=o.created_at ORDER BY reference) AS refs
    FROM orders o
    UNION ALL
    SELECT i.order_id,i.created_at,'lot',ARRAY(SELECT i.reference WHERE i.reference IS NOT NULL)
    FROM dated_items i
    UNION ALL
    SELECT c.order_id,c.completed_at,'signature',ARRAY(
      SELECT DISTINCT reference FROM items i WHERE i.order_id=c.order_id AND i.id=ANY(c.item_ids)
        AND i.pricing_stage='RENOVACAO' AND reference IS NOT NULL ORDER BY reference)
    FROM completions c
    UNION ALL
    SELECT o.id,o.reverted_at,'reversal',ARRAY[]::text[] FROM orders o
    WHERE o.reverted_at BETWEEN o.created_at AND snapshot_at
    UNION ALL
    SELECT i.order_id,coalesce(i.cancelled_at,i.reverted_at),'lot_cancelled',
      ARRAY(SELECT i.reference WHERE i.reference IS NOT NULL)
    FROM items i WHERE i.pricing_stage='RENOVACAO'
      AND coalesce(i.cancelled_at,i.reverted_at) BETWEEN i.created_at AND snapshot_at
  ), counted AS (
    SELECT e.order_id,(e.at AT TIME ZONE tz)::date AS day,
      count(*) FILTER (WHERE kind='sale') AS sales, count(*) FILTER (WHERE kind='lot') AS lots,
      count(*) FILTER (WHERE kind='signature') AS signatures,
      count(*) FILTER (WHERE kind='lot_cancelled') AS cancellations
    FROM events e WHERE e.at>=first_at AND e.at<end_at GROUP BY 1,2
  ), event_refs AS (
    SELECT e.order_id, (e.at AT TIME ZONE tz)::date AS day, array_agg(DISTINCT ref ORDER BY ref) AS refs
    FROM events e CROSS JOIN LATERAL unnest(e.refs) ref WHERE e.at>=first_at AND e.at<end_at
    GROUP BY 1,2
  ), grouped AS (
    SELECT c.day,jsonb_agg(jsonb_build_object(
      'order',o.id,'company',coalesce(o.exhibitor_id,o.id),'name',o.name,'refs',coalesce(r.refs,'{}'),
      'sales',c.sales,'lots',c.lots,'signatures',c.signatures,'cancelledLots',c.cancellations,
      'state',CASE WHEN o.reverted_at IS NOT NULL AND (o.reverted_at AT TIME ZONE tz)::date<=c.day THEN 'Estornada'
        WHEN cm.completed_at IS NOT NULL AND (cm.completed_at AT TIME ZONE tz)::date<=c.day THEN 'Assinatura confirmada'
        WHEN c.cancellations>0 THEN 'Com lotes cancelados'
        ELSE 'Registrada' END
    ) ORDER BY o.name NULLS LAST,o.id) records, sum(c.sales) sales,sum(c.lots) lots,sum(c.signatures) signatures
    FROM counted c JOIN orders o ON o.id=c.order_id
    LEFT JOIN completions cm ON cm.order_id=c.order_id
    LEFT JOIN event_refs r ON r.order_id=c.order_id AND r.day=c.day GROUP BY c.day
  ), report_span AS (
    SELECT greatest(previous_end, max(g.day)) AS visible_end FROM grouped g
  )
  SELECT jsonb_build_object('start',first_day,'end',span.visible_end,'firstSale',(
    SELECT (min(o.created_at) AT TIME ZONE tz)::date FROM orders o
  ),'days',(
    SELECT jsonb_agg(jsonb_build_object('day',d.day,'sales',coalesce(g.sales,0),'lots',coalesce(g.lots,0),
      'signatures',coalesce(g.signatures,0),'records',coalesce(g.records,'[]')) ORDER BY d.day)
    FROM (SELECT first_day+n AS day FROM generate_series(0, span.visible_end - first_day) n) d LEFT JOIN grouped g USING(day)
  ),'afterWindow',coalesce((
    SELECT jsonb_agg(jsonb_build_object('order',o.id,'day',(c.completed_at AT TIME ZONE tz)::date,'name',o.name,
      'refs',ARRAY(SELECT DISTINCT reference FROM items i WHERE i.order_id=o.id AND i.id=ANY(c.item_ids)
        AND i.pricing_stage='RENOVACAO' AND reference IS NOT NULL ORDER BY reference))
      ORDER BY c.completed_at,o.id)
    FROM orders o JOIN completions c ON c.order_id=o.id
    WHERE o.created_at>=first_at AND c.completed_at>=end_at
  ),'[]'),'coverage',jsonb_build_object('unplacedLots',(
    SELECT count(DISTINCT (i.order_id,i.lot_id)) FROM items i JOIN orders o ON o.id=i.order_id
    WHERE o.created_at>=first_at AND i.created_at<end_at
      AND NOT EXISTS (SELECT FROM dated_items d WHERE d.order_id=i.order_id AND d.lot_id=i.lot_id)
  ),'legacyWithoutConfirmation',(
    SELECT count(DISTINCT i.order_id) FROM items i JOIN orders o ON o.id=i.order_id
    WHERE o.created_at>=first_at AND i.contract_state='LEGACY_UNVERIFIED'
      AND NOT EXISTS (SELECT FROM completions c WHERE c.order_id=i.order_id)
  ),'salesWithoutStage',(
    SELECT count(*) FROM public.lot_sales s JOIN public.commercial_lots l ON l.id=s.lot_id AND l.project_id=p_project_id
    WHERE s.created_at>=first_at AND s.created_at<end_at
      AND NOT EXISTS (SELECT FROM public.lot_sale_order_items i WHERE i.sale_id=s.id AND i.lot_id=l.id)
  ))) INTO result FROM report_span span;
  RETURN result;
END $$;

DO $register$
DECLARE
  canonical constant text := $mig$-- Extensão do relatório da Renovação de 2028. A etapa vem do pedido.
-- Dezembro só aparece quando houver movimento registrado na janela.
CREATE OR REPLACE FUNCTION public.commercial_renewal_history(p_project_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  first_day constant date := date '2026-10-01';
  previous_end constant date := date '2026-11-30';
  renewal_cutoff constant date := date '2026-12-15';
  tz constant text := 'America/Sao_Paulo';
  first_at constant timestamptz := first_day::timestamp AT TIME ZONE tz;
  end_at constant timestamptz := (renewal_cutoff + 1)::timestamp AT TIME ZONE tz;
  snapshot_at constant timestamptz := statement_timestamp();
  result jsonb;
BEGIN
  PERFORM public._commercial_analytics_access(p_project_id);
  IF p_project_id IS DISTINCT FROM '0538d132-34dd-4347-a33c-526edac7339c'::uuid THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED' USING ERRCODE='42501';
  END IF;

  WITH orders AS MATERIALIZED (
    SELECT o.id, o.created_at, o.reverted_at, o.exhibitor_id,
      public.commercial_buyer_display_name(o.buyer_trade_name,o.buyer_name) name
    FROM public.lot_sale_orders o
    WHERE o.project_id=p_project_id AND o.stage='RENOVACAO'
      AND o.status IN ('CONFIRMED','REVERTED') AND o.created_at<end_at AND o.created_at<=snapshot_at
  ), items AS MATERIALIZED (
    SELECT i.id, i.order_id, i.lot_id, i.sale_id, i.created_at, i.contract_state,
      i.cancelled_at, i.pricing_stage, s.created_at sale_at, s.reverted_at,
      coalesce(nullif(i.public_identifier,''),nullif(i.display_name_snapshot,'')) reference
    FROM orders o JOIN public.lot_sale_order_items i ON i.order_id=o.id
    JOIN public.commercial_lots l ON l.id=i.lot_id AND l.project_id=p_project_id
    LEFT JOIN public.lot_sales s ON s.id=i.sale_id AND s.lot_id=i.lot_id
    WHERE i.created_at<=snapshot_at
  ), dated_items AS MATERIALIZED (
    -- Same transactional evidence as the replay: original items were saved
    -- with their order/sale. Later additions need an explicit audit event.
    SELECT DISTINCT ON (i.order_id,i.lot_id) i.*
    FROM items i JOIN orders o ON o.id=i.order_id
    WHERE i.pricing_stage IS NOT DISTINCT FROM 'RENOVACAO' AND i.sale_at=i.created_at
      AND (i.created_at=o.created_at OR EXISTS (
        SELECT FROM public.map_activity_logs a WHERE a.project_id=p_project_id AND a.lot_id=i.lot_id
          AND a.action='LOT_SALE_ITEM_ADDED' AND a.created_at=i.created_at
          AND (a.after_state->>'sale_id'=i.sale_id::text OR a.after_state->>'sale_order_id'=o.id::text)
      ))
    ORDER BY i.order_id,i.lot_id,i.created_at,i.id
  ), completions AS MATERIALIZED (
    SELECT c.order_id,c.completed_at,c.item_ids
    FROM public.commercial_signature_completions c JOIN orders o ON o.id=c.order_id
    WHERE c.cycle=1 AND c.project_id=p_project_id
      AND c.completed_at>=o.created_at AND c.completed_at<=snapshot_at
  ), events AS (
    SELECT o.id AS order_id, o.created_at AS at,'sale' AS kind,
      ARRAY(SELECT DISTINCT reference FROM items i WHERE i.order_id=o.id AND reference IS NOT NULL
        AND i.pricing_stage='RENOVACAO' AND i.created_at=o.created_at ORDER BY reference) AS refs
    FROM orders o
    UNION ALL
    SELECT i.order_id,i.created_at,'lot',ARRAY(SELECT i.reference WHERE i.reference IS NOT NULL)
    FROM dated_items i
    UNION ALL
    SELECT c.order_id,c.completed_at,'signature',ARRAY(
      SELECT DISTINCT reference FROM items i WHERE i.order_id=c.order_id AND i.id=ANY(c.item_ids)
        AND i.pricing_stage='RENOVACAO' AND reference IS NOT NULL ORDER BY reference)
    FROM completions c
    UNION ALL
    SELECT o.id,o.reverted_at,'reversal',ARRAY[]::text[] FROM orders o
    WHERE o.reverted_at BETWEEN o.created_at AND snapshot_at
    UNION ALL
    SELECT i.order_id,coalesce(i.cancelled_at,i.reverted_at),'lot_cancelled',
      ARRAY(SELECT i.reference WHERE i.reference IS NOT NULL)
    FROM items i WHERE i.pricing_stage='RENOVACAO'
      AND coalesce(i.cancelled_at,i.reverted_at) BETWEEN i.created_at AND snapshot_at
  ), counted AS (
    SELECT e.order_id,(e.at AT TIME ZONE tz)::date AS day,
      count(*) FILTER (WHERE kind='sale') AS sales, count(*) FILTER (WHERE kind='lot') AS lots,
      count(*) FILTER (WHERE kind='signature') AS signatures,
      count(*) FILTER (WHERE kind='lot_cancelled') AS cancellations
    FROM events e WHERE e.at>=first_at AND e.at<end_at GROUP BY 1,2
  ), event_refs AS (
    SELECT e.order_id, (e.at AT TIME ZONE tz)::date AS day, array_agg(DISTINCT ref ORDER BY ref) AS refs
    FROM events e CROSS JOIN LATERAL unnest(e.refs) ref WHERE e.at>=first_at AND e.at<end_at
    GROUP BY 1,2
  ), grouped AS (
    SELECT c.day,jsonb_agg(jsonb_build_object(
      'order',o.id,'company',coalesce(o.exhibitor_id,o.id),'name',o.name,'refs',coalesce(r.refs,'{}'),
      'sales',c.sales,'lots',c.lots,'signatures',c.signatures,'cancelledLots',c.cancellations,
      'state',CASE WHEN o.reverted_at IS NOT NULL AND (o.reverted_at AT TIME ZONE tz)::date<=c.day THEN 'Estornada'
        WHEN cm.completed_at IS NOT NULL AND (cm.completed_at AT TIME ZONE tz)::date<=c.day THEN 'Assinatura confirmada'
        WHEN c.cancellations>0 THEN 'Com lotes cancelados'
        ELSE 'Registrada' END
    ) ORDER BY o.name NULLS LAST,o.id) records, sum(c.sales) sales,sum(c.lots) lots,sum(c.signatures) signatures
    FROM counted c JOIN orders o ON o.id=c.order_id
    LEFT JOIN completions cm ON cm.order_id=c.order_id
    LEFT JOIN event_refs r ON r.order_id=c.order_id AND r.day=c.day GROUP BY c.day
  ), report_span AS (
    SELECT greatest(previous_end, max(g.day)) AS visible_end FROM grouped g
  )
  SELECT jsonb_build_object('start',first_day,'end',span.visible_end,'firstSale',(
    SELECT (min(o.created_at) AT TIME ZONE tz)::date FROM orders o
  ),'days',(
    SELECT jsonb_agg(jsonb_build_object('day',d.day,'sales',coalesce(g.sales,0),'lots',coalesce(g.lots,0),
      'signatures',coalesce(g.signatures,0),'records',coalesce(g.records,'[]')) ORDER BY d.day)
    FROM (SELECT first_day+n AS day FROM generate_series(0, span.visible_end - first_day) n) d LEFT JOIN grouped g USING(day)
  ),'afterWindow',coalesce((
    SELECT jsonb_agg(jsonb_build_object('order',o.id,'day',(c.completed_at AT TIME ZONE tz)::date,'name',o.name,
      'refs',ARRAY(SELECT DISTINCT reference FROM items i WHERE i.order_id=o.id AND i.id=ANY(c.item_ids)
        AND i.pricing_stage='RENOVACAO' AND reference IS NOT NULL ORDER BY reference))
      ORDER BY c.completed_at,o.id)
    FROM orders o JOIN completions c ON c.order_id=o.id
    WHERE o.created_at>=first_at AND c.completed_at>=end_at
  ),'[]'),'coverage',jsonb_build_object('unplacedLots',(
    SELECT count(DISTINCT (i.order_id,i.lot_id)) FROM items i JOIN orders o ON o.id=i.order_id
    WHERE o.created_at>=first_at AND i.created_at<end_at
      AND NOT EXISTS (SELECT FROM dated_items d WHERE d.order_id=i.order_id AND d.lot_id=i.lot_id)
  ),'legacyWithoutConfirmation',(
    SELECT count(DISTINCT i.order_id) FROM items i JOIN orders o ON o.id=i.order_id
    WHERE o.created_at>=first_at AND i.contract_state='LEGACY_UNVERIFIED'
      AND NOT EXISTS (SELECT FROM completions c WHERE c.order_id=i.order_id)
  ),'salesWithoutStage',(
    SELECT count(*) FROM public.lot_sales s JOIN public.commercial_lots l ON l.id=s.lot_id AND l.project_id=p_project_id
    WHERE s.created_at>=first_at AND s.created_at<end_at
      AND NOT EXISTS (SELECT FROM public.lot_sale_order_items i WHERE i.sale_id=s.id AND i.lot_id=l.id)
  ))) INTO result FROM report_span span;
  RETURN result;
END $$;
$mig$;
BEGIN
  IF encode(sha256(convert_to(canonical, 'UTF8')), 'hex')
     <> 'b3b7b541c19b9c54ebeb8a8faf423d8e285c3dc9eb310dca86484e2a27686b70' THEN
    RAISE EXCEPTION 'CANONICAL_HASH_MISMATCH';
  END IF;
  IF (SELECT md5(btrim(p.prosrc, E'\n')) FROM pg_proc p
      WHERE p.oid = 'public.commercial_renewal_history(uuid)'::regprocedure)
     IS DISTINCT FROM '850b1ded5d5452730727b9ae3d81c78f' THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED new function body differs from expected';
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  VALUES ('20261202233000', 'commercial_renewal_december', ARRAY[canonical]);
END $register$;