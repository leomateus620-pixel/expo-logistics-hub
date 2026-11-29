-- Private read model. One MVCC snapshot for the complete replay and current inventory.
CREATE OR REPLACE FUNCTION public.commercial_map_timeline(p_project_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  snapshot_at constant timestamptz := statement_timestamp();
  result jsonb;
BEGIN
  -- The project UUID is the edition binding used by the official 2028 cadastral revision.
  IF auth.uid() IS NULL OR p_project_id IS DISTINCT FROM '0538d132-34dd-4347-a33c-526edac7339c'::uuid
    OR NOT EXISTS (SELECT FROM public.map_projects p JOIN public.org_members m ON m.org_id=p.org_id
      WHERE p.id=p_project_id AND NOT p.is_archived AND m.user_id=auth.uid() AND m.is_active
        AND (m.role IN ('admin','gestor')
          OR (m.role='operador' AND NOT EXISTS (SELECT FROM public.user_capabilities c WHERE c.user_id=m.user_id
            AND c.org_id=m.org_id AND c.capability='restricted_scope'))
          OR EXISTS (SELECT FROM public.user_capabilities c WHERE c.user_id=m.user_id AND c.org_id=m.org_id
            AND c.capability IN ('map.view','full_access')))) THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED' USING ERRCODE='42501';
  END IF;

  WITH RECURSIVE ancestry AS (
    SELECT l.id lot, e.id, e.parent_entity_id parent, e.segment_id segment, ARRAY[e.id] path,
      false interior, l.created_at born, l.archived_at retired, e.is_archived, l.entity_id entity,
      CASE WHEN l.cession_id IS NOT NULL THEN 'CEDED' ELSE l.status END status
    FROM public.commercial_lots l JOIN public.map_entities e ON e.id=l.entity_id AND e.project_id=l.project_id
    WHERE l.project_id=p_project_id AND e.classification='SELLABLE_LOT' AND NOT l.is_covered
      AND l.commercial_unit='SQUARE_METER' AND l.commercial_package_role IS NULL
      AND NOT (e.metadata ?| ARRAY['pavilionPublicIdentifier','pavilionModuleKey','moduleNumber'])
      AND coalesce(e.metadata->>'interiorOnly','false') <> 'true'
    UNION ALL
    SELECT a.lot,e.id,e.parent_entity_id,coalesce(a.segment,e.segment_id),a.path||e.id,
      a.interior OR e.classification IN ('PAVILION','INTERNAL_STAND'),a.born,a.retired,a.is_archived,a.entity,a.status
    FROM ancestry a JOIN public.map_entities e ON e.id=a.parent AND e.project_id=p_project_id
    WHERE NOT e.id=ANY(a.path) AND cardinality(a.path)<64
  ), lots AS MATERIALIZED (
    SELECT a.*, s.slug FROM ancestry a JOIN public.map_segments s ON s.id=a.segment AND s.project_id=p_project_id
    WHERE a.parent IS NULL AND NOT a.interior AND s.is_active
      AND s.slug IN ('espaco-automovel','industria-comercio-servicos','exporural')
  ), sales AS MATERIALIZED (
    SELECT s.id sale,l.lot,s.created_at,s.status,s.reverted_at,i.id item,i.contract_state,
      i.signed_at,i.cancelled_at,i.created_at item_registered,o.created_at order_registered,
      o.id ord,o.status order_status,o.exhibitor_id company,
      public.commercial_buyer_display_name(o.buyer_trade_name,o.buyer_name) company_name
    FROM lots l JOIN public.lot_sales s ON s.lot_id=l.lot
    LEFT JOIN public.lot_sale_order_items i ON i.sale_id=s.id AND i.lot_id=l.lot
    LEFT JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=p_project_id
    WHERE i.id IS NULL OR o.id IS NOT NULL
  ), activity AS MATERIALIZED (
    SELECT a.id,a.created_at at,a.lot_id lot,a.action,a.after_state detail
    FROM public.map_activity_logs a JOIN lots l ON l.lot=a.lot_id
    WHERE a.project_id=p_project_id AND a.created_at<=snapshot_at
      AND a.action IN ('LOT_SALE_OPEN','LOT_SOLD','LOT_SALE_ITEM_ADDED','SPACE_CEDED')
  ), audited_registrations AS MATERIALIZED (
    -- The item/sale and the corresponding audit entry are inserted by the same transaction.
    -- Matching its instant also distinguishes repeated additions of a lot to the same order.
    SELECT DISTINCT ON (s.sale) s.*,a.at,a.action,a.detail->>'status' stock
    FROM sales s JOIN activity a ON a.lot=s.lot AND a.at=s.created_at
      AND (a.detail->>'sale_id'=s.sale::text OR a.detail->>'sale_order_id'=s.ord::text)
    WHERE (a.action='LOT_SALE_OPEN' AND a.detail->>'status'='SALE_OPEN')
      OR (a.action='LOT_SOLD' AND a.detail->>'status'='SOLD')
      OR (a.action='LOT_SALE_ITEM_ADDED' AND a.detail->>'status' IN ('SOLD','SALE_OPEN'))
    ORDER BY s.sale,a.id
  ), registrations AS MATERIALIZED (
    SELECT * FROM audited_registrations
    UNION ALL
    -- A committed original order, item and linked sale written together prove
    -- registration even when the audit is missing. They do not prove its color.
    SELECT s.*,s.created_at,'REGISTERED',NULL::text FROM sales s
    WHERE s.order_status IN ('CONFIRMED','REVERTED') AND s.order_registered=s.item_registered
      AND s.item_registered=s.created_at AND s.created_at<=snapshot_at
      AND NOT EXISTS (SELECT FROM audited_registrations r WHERE r.sale=s.sale)
  ), edits AS MATERIALIZED (
    SELECT after_state->>'order_id' ord,created_at,
      public.commercial_buyer_display_name(before_state->>'buyer_trade_name',before_state->>'buyer_name') old_name
    FROM public.map_activity_logs WHERE project_id=p_project_id AND action='SALE_EXHIBITOR_EDITED'
      AND after_state->>'order_id' IS NOT NULL
  ), movements AS (
    SELECT r.lot,coalesce(r.ord,r.sale) ord,r.company,r.company_name,r.at,
      CASE WHEN r.action='REGISTERED' THEN 'registered' WHEN r.action='LOT_SALE_ITEM_ADDED' THEN 'revision'
           WHEN r.stock='SALE_OPEN' THEN 'open' ELSE 'legacy' END kind
    FROM registrations r
    UNION ALL
    SELECT s.lot,s.ord,s.company,s.company_name,s.signed_at,'signed' FROM sales s
    WHERE s.signed_at BETWEEN s.created_at AND snapshot_at AND s.contract_state IN ('SIGNED','CANCELLED')
      AND (EXISTS (SELECT FROM public.map_activity_logs a WHERE a.project_id=p_project_id AND a.lot_id=s.lot
        AND a.action='LOT_SALE_CONFIRMED' AND a.after_state->>'item_id'=s.item::text AND a.created_at=s.signed_at)
        OR EXISTS (SELECT FROM public.commercial_signature_completions c WHERE c.project_id=p_project_id
          AND c.order_id=s.ord AND s.item=ANY(c.item_ids) AND s.signed_at<=c.completed_at))
    UNION ALL
    SELECT s.lot,coalesce(s.ord,s.sale),s.company,s.company_name,s.reverted_at,'cancelled'
    FROM sales s WHERE s.status='REVERTED' AND s.reverted_at BETWEEN s.created_at AND snapshot_at
    UNION ALL
    SELECT s.lot,c.order_id,s.company,s.company_name,c.completed_at,'completed'
    FROM public.commercial_signature_completions c JOIN sales s ON s.ord=c.order_id AND s.item=ANY(c.item_ids)
    WHERE c.project_id=p_project_id AND c.cycle=1 AND c.completed_at BETWEEN c.registered_at AND snapshot_at
  ), history AS (
    SELECT h.lot_id lot,h.changed_at at,h.new_status status FROM public.lot_status_history h JOIN lots l ON l.lot=h.lot_id
    WHERE h.changed_at<=snapshot_at
    UNION ALL SELECT lot,at,stock FROM registrations WHERE stock IS NOT NULL
    UNION ALL SELECT lot,at,'CEDED' FROM activity WHERE action='SPACE_CEDED'
    UNION ALL SELECT lot,at,'SOLD' FROM movements WHERE kind='signed'
  ), states AS (
    -- Incompatible writes at the same instant have no trustworthy order.
    SELECT h.lot,h.at,CASE WHEN count(DISTINCT h.status)=1 THEN min(h.status)
      -- The cession transaction stores UNAVAILABLE and audits SPACE_CEDED.
      WHEN bool_and(h.status IN ('CEDED','UNAVAILABLE')) AND bool_or(h.status='CEDED') THEN 'CEDED'
      WHEN bool_and(h.status IN ('SOLD','SALE_OPEN')) AND EXISTS (
        SELECT FROM registrations r JOIN movements m ON m.lot=r.lot AND m.ord=r.ord AND m.kind='signed'
        WHERE r.lot=h.lot AND r.at=h.at AND m.at=h.at AND r.stock='SALE_OPEN'
          AND NOT EXISTS (SELECT FROM registrations other WHERE other.lot=h.lot AND other.at=h.at AND other.sale<>r.sale)
      ) THEN 'SOLD' ELSE 'UNKNOWN' END status
    FROM history h GROUP BY h.lot,h.at
  ), versions AS (
    SELECT g.entity_id,g.geometry_id,g.version,g.created_at,g.superseded_at until_at,g.geometry,g.elevation,g.extrusion_height,
      NULL::timestamptz observed FROM public.map_geometry_versions g JOIN lots l ON l.entity=g.entity_id
    WHERE g.project_id=p_project_id
    UNION ALL
    SELECT g.entity_id,g.id,g.version,g.created_at,NULL,g.geometry,g.elevation,g.extrusion_height,g.updated_at
    FROM public.map_entity_geometries g JOIN lots l ON l.entity=g.entity_id WHERE g.project_id=p_project_id AND g.is_current
  ), shapes AS (
    SELECT l.lot,v.version,v.geometry,v.elevation,v.extrusion_height,
      greatest(l.born, CASE WHEN v.version=1 THEN v.created_at
        ELSE coalesce(prev.until_at,v.observed,'infinity'::timestamptz) END) since,
      least(v.until_at,l.retired) until_at
    FROM versions v JOIN lots l ON l.entity=v.entity_id
    LEFT JOIN versions prev ON prev.geometry_id=v.geometry_id AND prev.version=v.version-1
  ), current_sales AS (
    SELECT s.lot,count(DISTINCT s.sale) n,min(s.status) status,
      count(*)<>count(DISTINCT s.sale) OR bool_or(s.order_status='REVERTED') OR bool_or((s.item IS NOT NULL AND NOT (
        (s.status='OPEN' AND s.contract_state='PENDING_SIGNATURE') OR
        (s.status='CONFIRMED' AND s.contract_state IN ('SIGNED','LEGACY_UNVERIFIED'))))) inconsistent
    FROM sales s WHERE s.status IN ('OPEN','CONFIRMED') AND s.reverted_at IS NULL GROUP BY s.lot
  )
  SELECT jsonb_build_object(
    'asOf',snapshot_at,'firstAt',(SELECT min(at) FROM registrations),
    'undatedSales',(SELECT count(DISTINCT sale) FROM sales s WHERE NOT EXISTS(SELECT FROM registrations r WHERE r.sale=s.sale)),
    'unverifiedCompletions',(SELECT count(DISTINCT s.sale) FROM sales s WHERE
      s.contract_state='LEGACY_UNVERIFIED' OR (s.status='CONFIRMED' AND s.item IS NULL)
      OR (s.contract_state='SIGNED' AND NOT EXISTS (SELECT FROM public.commercial_signature_completions c
        WHERE c.order_id=s.ord AND c.project_id=p_project_id) AND NOT EXISTS
          (SELECT FROM sales pending WHERE pending.ord=s.ord AND pending.contract_state='PENDING_SIGNATURE'))),
    'lots',coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.lot,'sector',l.slug,'born',l.born,'retired',l.retired,
      'current',CASE WHEN l.retired IS NULL AND NOT l.is_archived THEN l.status END,
      'conflict',coalesce(s.inconsistent,false) OR coalesce(s.n,0)<>CASE WHEN l.status IN ('SALE_OPEN','SOLD') THEN 1 ELSE 0 END
        OR (l.status='SALE_OPEN' AND s.status='CONFIRMED') OR (l.status='SOLD' AND s.status='OPEN')) ORDER BY l.lot)
      FROM lots l LEFT JOIN current_sales s USING(lot)),'[]'),
    'states',coalesce((SELECT jsonb_agg(jsonb_build_object('lot',lot,'at',at,'status',status) ORDER BY at,lot) FROM states),'[]'),
    'events',coalesce((SELECT jsonb_agg(jsonb_build_object('lot',lot,'order',ord,'company',company,
      'name',CASE WHEN company IS NULL THEN NULL WHEN correction.created_at IS NOT NULL THEN correction.name ELSE company_name END,
      'kind',kind,'at',at) ORDER BY at,kind,m.ord,lot) FROM movements m
      LEFT JOIN LATERAL (
        SELECT e.created_at,CASE WHEN e.created_at>m.at AND count(*)=1 THEN min(e.old_name) END name
        FROM edits e WHERE e.ord=m.ord::text AND e.created_at>=m.at
        GROUP BY e.created_at ORDER BY e.created_at LIMIT 1
      ) correction ON true),'[]'),
    'shapes',coalesce((SELECT jsonb_agg(jsonb_build_object('lot',lot,'since',since,'until',until_at,'rings',geometry->'coordinates',
      'height',elevation+greatest(extrusion_height,0.025)) ORDER BY lot,since,version)
      FROM shapes WHERE since<=snapshot_at AND (until_at IS NULL OR until_at>since)),'[]')
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.commercial_map_timeline(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.commercial_map_timeline(uuid) TO authenticated;
