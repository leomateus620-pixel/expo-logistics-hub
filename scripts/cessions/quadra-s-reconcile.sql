-- Uma leitura MVCC. Valores em reais, áreas em m², percentuais sobre o inventário comercial.
WITH inventory AS MATERIALIZED (
  SELECT l.id, l.status, l.cession_id, s.slug, q.public_identifier parent,
    CASE WHEN l.commercial_unit='SQUARE_METER' THEN l.official_area_sqm END area,
    l.status <> 'UNAVAILABLE' AND l.cession_id IS NULL eligible,
    CASE WHEN l.status IN ('SALE_OPEN','SOLD') THEN sale.value
      WHEN p.resolution_status <> 'EXCLUIDO' THEN p.renovacao_total END renewal,
    CASE WHEN l.status IN ('SALE_OPEN','SOLD') THEN sale.value
      WHEN p.resolution_status <> 'EXCLUIDO' THEN p.segunda_total END second_stage
  FROM commercial_lots l
  JOIN map_entities e ON e.id=l.entity_id AND NOT e.is_archived
  LEFT JOIN map_segments s ON s.id=e.segment_id
  LEFT JOIN map_entities q ON q.id=e.parent_entity_id
  LEFT JOIN commercial_lot_pricing_2028 p ON p.lot_id=l.id AND p.entity_id=e.id
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(*)=1 THEN min(coalesce(pix_net_amount,negotiated_value)) END value
    FROM lot_sales WHERE lot_id=l.id AND status=CASE l.status WHEN 'SOLD' THEN 'CONFIRMED' WHEN 'SALE_OPEN' THEN 'OPEN' END
  ) sale ON true
  WHERE l.project_id='0538d132-34dd-4347-a33c-526edac7339c' AND l.archived_at IS NULL
    AND (l.commercial_package_role IS DISTINCT FROM 'COMPONENT' OR l.status IN ('SALE_OPEN','SOLD'))
    AND NOT EXISTS (SELECT FROM commercial_lots c JOIN map_entities ce ON ce.id=c.entity_id AND NOT ce.is_archived
      WHERE c.commercial_package_principal_lot_id=l.id AND c.archived_at IS NULL AND c.status IN ('SALE_OPEN','SOLD'))
    AND (EXISTS (SELECT FROM map_entity_geometries g WHERE g.entity_id=e.id AND g.is_current)
      OR e.classification='FOOD_POINT' OR l.commercial_package_role='PRINCIPAL')
), totals AS (
  SELECT scope, count(*) physical, sum(area) physical_area, count(cession_id) ceded, count(DISTINCT cession_id) operations,
    count(*) FILTER(WHERE eligible) qty, sum(area) FILTER(WHERE eligible) sqm,
    count(*) FILTER(WHERE status='AVAILABLE') available, sum(area) FILTER(WHERE status='AVAILABLE') available_sqm,
    sum(renewal) FILTER(WHERE eligible) r, sum(second_stage) FILTER(WHERE eligible) s,
    sum(renewal) FILTER(WHERE status='AVAILABLE') r_available, sum(second_stage) FILTER(WHERE status='AVAILABLE') s_available,
    count(*) FILTER(WHERE eligible AND renewal IS NULL) pending_r, count(*) FILTER(WHERE eligible AND second_stage IS NULL) pending_s,
    count(*) FILTER(WHERE status='SOLD') sold, count(*) FILTER(WHERE status='SALE_OPEN') opened,
    coalesce(sum(renewal) FILTER(WHERE status='SOLD'),0) confirmed,
    coalesce(sum(renewal) FILTER(WHERE status='SALE_OPEN'),0) ongoing,
    coalesce(sum(area) FILTER(WHERE status='SOLD'),0) sold_sqm,
    coalesce(sum(area) FILTER(WHERE status='SALE_OPEN'),0) open_sqm
  FROM inventory CROSS JOIN (VALUES ('Parque'),('Expo Rural'),('Quadra S')) v(scope)
  WHERE scope='Parque' OR (slug='exporural' AND (scope='Expo Rural' OR parent='QUADRA-S'))
  GROUP BY scope
), finance AS (
  SELECT count(DISTINCT o.id) orders, count(a.id) installments, sum(a.amount) FILTER(WHERE a.payment_status='PAID') received,
    count(*) FILTER(WHERE a.payment_status='PAID') paid, sum(a.amount) FILTER(WHERE a.payment_status='PENDING' AND o.status<>'REVERTED') outstanding
  FROM lot_sale_orders o LEFT JOIN lot_sale_installments a ON a.order_id=o.id WHERE project_id='0538d132-34dd-4347-a33c-526edac7339c'
)
SELECT t.*,round(100.0*sold/nullif(qty,0),4) pct_qty,round(100*sold_sqm/nullif(sqm,0),4) pct_sqm,
  round(100*confirmed/nullif(r,0),4) pct_r,round(100*confirmed/nullif(s,0),4) pct_s,
  round(100.0*(sold+opened)/nullif(qty,0),4) progress_qty,
  round(100*(sold_sqm+open_sqm)/nullif(sqm,0),4) progress_sqm,
  round(100*(confirmed+ongoing)/nullif(r,0),4) progress_r,
  round(100*(confirmed+ongoing)/nullif(s,0),4) progress_s,
  CASE WHEN scope='Parque' THEN to_jsonb(f) END finance FROM totals t CROSS JOIN finance f ORDER BY physical DESC;
