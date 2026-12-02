-- Public prices use only the published Second Stage, on an available offer.
CREATE FUNCTION app_private.public_second_stage(_availability text, _pricing jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN _availability = 'AVAILABLE' AND _pricing->>'resolutionStatus' = 'OK'
    AND jsonb_typeof(_pricing->'segundaTotal') = 'number' AND (_pricing->>'segundaTotal')::numeric > 0
  THEN jsonb_strip_nulls(jsonb_build_object(
    'resolutionStatus', 'OK',
    'segundaTotal', _pricing->'segundaTotal',
    'segundaPricePerSqm', CASE WHEN jsonb_typeof(_pricing->'segundaPricePerSqm') = 'number'
      AND (_pricing->>'segundaPricePerSqm')::numeric > 0 THEN _pricing->'segundaPricePerSqm' END
  )) END
$$;

-- Keep dedicated tokens, area metadata, and navigation. Only the safe wrappers
-- are callable from PostgREST, including by an older client.
ALTER FUNCTION public.public_map_inventory(text,text) SET SCHEMA app_private;
ALTER FUNCTION public.public_map_lot(text,text,uuid) SET SCHEMA app_private;
REVOKE ALL ON FUNCTION app_private.public_map_inventory(text,text),
  app_private.public_map_lot(text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION app_private.public_map_current_offer(_lot jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$

  SELECT (_lot - 'pricing') || CASE WHEN offer IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('pricing',offer) END
  FROM (SELECT CASE WHEN _lot->>'packageRole' IS NULL AND _lot->>'cession' IS NULL
    THEN app_private.public_second_stage(_lot->>'availability', _lot->'pricing') END AS offer) p
$$;

CREATE FUNCTION public.public_map_inventory(_slug text, _token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE reply jsonb := app_private.public_map_inventory(_slug,_token);
BEGIN
  RETURN jsonb_set(reply,'{lots}',(
    SELECT coalesce(jsonb_agg(app_private.public_map_current_offer(l) ORDER BY n),'[]')
    FROM jsonb_array_elements(reply->'lots') WITH ORDINALITY items(l,n)
  ));
END $$;

CREATE FUNCTION public.public_map_lot(_slug text, _token text, _lot_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app_private.public_map_current_offer(app_private.public_map_lot(_slug,_token,_lot_id))
$$;
REVOKE ALL ON FUNCTION public.public_map_inventory(text,text),public.public_map_lot(text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_map_inventory(text,text),public.public_map_lot(text,text,uuid) TO anon,authenticated;

-- Public Park references are stable, but are different from the cadastral IDs.
CREATE FUNCTION app_private.park_lot_ref(_id uuid) RETURNS uuid
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT md5('fenasoja-park/lot/v1/'||_id)::uuid
$$;
CREATE FUNCTION app_private.park_entity_ref(_id uuid) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT 'park:'||md5('fenasoja-park/entity/v1/'||_id)
$$;

CREATE OR REPLACE FUNCTION public.public_park_inventory(_view text DEFAULT NULL, _lot uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  PERFORM app_private.park_project();
  IF (_view IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_private.park_active_scopes WHERE slug=_view))
    OR (_lot IS NOT NULL AND _view IS NULL) THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;

  WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view)),
  groups AS (SELECT slug,array_agg(entity_id) AS entities FROM members GROUP BY slug),
  identities AS MATERIALIZED (
    SELECT g.*, app_private.public_map_sold_company_projection(app_private.park_source(g.slug),g.entities) AS buyers
    FROM groups g
  ), projected AS (
    SELECT m.slug, l.id, jsonb_strip_nulls(jsonb_build_object(
      'scope',m.slug, 'id',app_private.park_lot_ref(l.id), 'entityId',app_private.park_entity_ref(m.entity_id),
      'publicIdentifier',l.public_identifier,'block',l.block,'lotNumber',l.lot_number,
      'levelLabel',l.level_label,'displayName',l.display_name,'officialAreaSqm',l.official_area_sqm,
      'commercialUnit',coalesce(pack.value->>'commercialUnit',l.commercial_unit),
      'availability',coalesce(cession.value->>'availability',pack.value->>'availability',public.public_map_lot_availability(l.status::text)),
      'cell',CASE WHEN e.classification='INTERNAL_STAND' AND e.metadata->>'pavilionModuleKey' ~ '^B[0-9]+:module:[0-9]{3}$'
        THEN e.metadata->>'pavilionModuleKey' END,
      'packageRole',pack.value->>'packageRole',
      'packagePrincipalLotId',app_private.park_lot_ref((pack.value->>'packagePrincipalLotId')::uuid),
      'buyerName',coalesce(company.data->>'buyerTradeName',interior.trade_name),
      'buyerIdentityEligible',company.data->'buyerIdentityEligible',
      'buyerGroupKey',company.data->'buyerGroupKey',
      'buyerTradeName',company.data->'buyerTradeName'
    )) || CASE WHEN cession.value ? 'cession' THEN jsonb_build_object('cession',
      jsonb_build_object('marker',cession.value->'cession'->'marker')) ELSE '{}'::jsonb END
    || CASE WHEN _lot IS NULL THEN '{}'::jsonb ELSE jsonb_strip_nulls(jsonb_build_object(
      'isCorner',l.is_corner,'isCovered',l.is_covered,'hasWater',l.has_water,
      'hasElectricity',l.has_electricity,'hasInternet',l.has_internet,
      'pricing', CASE WHEN l.status='AVAILABLE' AND l.commercial_package_role IS NULL AND l.cession_id IS NULL
        THEN app_private.public_second_stage(l.status::text,jsonb_build_object(
          'resolutionStatus',p.resolution_status,'segundaTotal',p.segunda_total,'segundaPricePerSqm',p.segunda_price_per_sqm
        )) END
    )) END AS dto
    FROM members m JOIN identities i USING (slug)
    JOIN public.commercial_lots l ON l.id=m.lot_id JOIN public.map_entities e ON e.id=m.entity_id
    CROSS JOIN LATERAL (SELECT app_private.public_map_package_projection(l.id,l.commercial_package_role,l.commercial_package_principal_lot_id,i.entities) AS value) pack
    CROSS JOIN LATERAL (SELECT app_private.public_cession_projection(l.cession_id) AS value) cession
    CROSS JOIN LATERAL (SELECT CASE WHEN l.status='SOLD' AND l.commercial_package_role IS NULL AND l.cession_id IS NULL
      THEN i.buyers->l.id::text END AS data) company
    LEFT JOIN LATERAL (
      -- Interiors already authorize confirmed companies. Only a recorded
      -- trading name can cross this projection.
      SELECT CASE WHEN count(*)=1 THEN min(nullif(btrim(s.buyer_trade_name),'')) END trade_name
      FROM public.lot_sales s WHERE s.lot_id=l.id AND s.status='CONFIRMED' AND s.reverted_at IS NULL
        AND (NOT EXISTS (SELECT FROM public.lot_sale_order_items oi WHERE oi.sale_id=s.id)
          OR EXISTS (SELECT FROM public.lot_sale_order_items oi JOIN public.lot_sale_orders o ON o.id=oi.order_id
            WHERE oi.sale_id=s.id AND oi.lot_id=l.id AND oi.cancelled_at IS NULL
              AND oi.contract_state IN ('SIGNED','LEGACY_UNVERIFIED')
              AND o.project_id=l.project_id AND o.status='CONFIRMED' AND o.reverted_at IS NULL))
    ) interior ON i.buyers IS NULL AND l.status='SOLD' AND l.commercial_package_role IS NULL AND l.cession_id IS NULL
    LEFT JOIN public.commercial_lot_pricing_2028 p ON _lot IS NOT NULL AND l.status='AVAILABLE' AND p.lot_id=l.id
    WHERE _lot IS NULL OR app_private.park_lot_ref(l.id)=_lot
  )
  SELECT coalesce(jsonb_agg(dto ORDER BY slug,id),'[]') INTO result FROM projected;
  IF _lot IS NOT NULL AND jsonb_array_length(result)<>1 THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  RETURN CASE WHEN _lot IS NULL THEN result ELSE result->0 END;
END $$;

CREATE OR REPLACE FUNCTION public.public_park_geometry(_view text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE project uuid := app_private.park_project();
BEGIN
  IF _view IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_private.park_active_scopes WHERE slug=_view AND pavilion_id IS NOT NULL)
    THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  RETURN (WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view))
    SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'kind',e.classification,'rings',rings.coords,'height',g.extrusion_height,
      'id',coalesce(app_private.park_entity_ref(m.entity_id),app_private.park_entity_ref(s.pavilion_id),
        CASE WHEN e.classification='QUADRA' THEN app_private.park_entity_ref(e.id) ELSE 'context:'||e.public_identifier END),
      'code',e.public_identifier,'scope',m.slug,'elevation',nullif(g.elevation,0),'rotation',nullif(g.rotation,0),
      'parent',CASE WHEN m.entity_id IS NOT NULL THEN app_private.park_entity_ref(e.parent_entity_id) END,
      'cadGrid',CASE WHEN m.entity_id IS NOT NULL AND e.metadata->>'cartographicAreaOnly'='true' THEN true END,
      'outline',CASE WHEN e.metadata->>'renderMode'='outline' THEN true END,
      'rural',CASE WHEN e.metadata->>'areaCode'='EXPORURAL' THEN true END,
      'revised',CASE WHEN e.metadata->>'geometryRevision' LIKE '2028-exporural-%' THEN true END,
      'roof',s.slug,'label',CASE e.public_identifier WHEN 'B12' THEN 'Casa da Soja'
        WHEN 'C1' THEN 'Centro de Eventos' WHEN 'F' THEN 'Arena Sicredi - Icatu' WHEN 'D3' THEN 'Mirante'
        WHEN 'B20' THEN 'Praça das Nações' ELSE CASE WHEN e.classification IN ('ROAD','PEDESTRIAN_PATH','QUADRA') THEN e.name END END,
      'anchor',CASE WHEN m.entity_id IS NOT NULL AND jsonb_typeof(e.metadata->'labelAnchor')='array'
        AND jsonb_typeof(e.metadata->'labelAnchor'->0)='number' AND jsonb_typeof(e.metadata->'labelAnchor'->1)='number'
        THEN jsonb_build_array(e.metadata->'labelAnchor'->0,e.metadata->'labelAnchor'->1) END
    )) ORDER BY e.id),'[]') FROM public.map_entities e
    JOIN public.map_entity_geometries g ON g.entity_id=e.id AND g.is_current
    LEFT JOIN members m ON m.entity_id=e.id LEFT JOIN app_private.park_active_scopes s ON s.pavilion_id=e.id
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(points.coords ORDER BY ring.n) coords FROM jsonb_array_elements(g.geometry->'coordinates') WITH ORDINALITY ring(r,n)
      CROSS JOIN LATERAL (SELECT jsonb_agg(jsonb_build_array(round((p->>0)::numeric,4),round((p->>1)::numeric,4)) ORDER BY n) coords
        FROM jsonb_array_elements(ring.r) WITH ORDINALITY point(p,n)
        WHERE jsonb_typeof(p->0)='number' AND jsonb_typeof(p->1)='number') points
    ) rings
    WHERE e.project_id=project AND NOT e.is_archived AND rings.coords IS NOT NULL AND
      (m.entity_id IS NOT NULL OR s.slug=_view OR (_view IS NULL AND e.metadata->>'pavilionPublicIdentifier' IS NULL AND e.classification IN
        ('ROAD','PEDESTRIAN_PATH','GREEN_AREA','WATER','QUADRA','PAVILION','GATE','ATTRACTION','BUILDING','PARKING',
         'ADMINISTRATION','EVENT_VENUE','LIVESTOCK_AREA','RESTAURANT','LANDMARK','FOOD_AREA','SERVICE','RURAL_EXHIBITION','RESTROOM','SECURITY','EMERGENCY','CHEMICAL_RESTROOM','TREE'))));
END $$;

CREATE OR REPLACE FUNCTION public.public_park_lot(_view text, _lot uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  detail jsonb;
  thumbnail text;
BEGIN
  IF _lot IS NULL THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  detail := public.public_park_inventory(_view, _lot);
  IF detail->>'availability' = 'SOLD' THEN
    SELECT app_private.park_preview_webp(obj.user_metadata->>'park_preview_webp') INTO thumbnail
    FROM app_private.park_members(_view) m
    JOIN storage.objects obj ON obj.name=(SELECT public.public_park_logo_object(_view,m.lot_id))
    WHERE obj.bucket_id='commercial-sale-logos'
      AND app_private.park_lot_ref(m.lot_id)=_lot
      AND obj.metadata->>'mimetype'='image/webp';
  END IF;
  RETURN CASE WHEN thumbnail IS NULL THEN detail ELSE detail || jsonb_build_object('logoWebp',thumbnail) END;
END $$;
REVOKE ALL ON FUNCTION public.public_park_lot(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_lot(text,uuid) TO anon,authenticated;


-- Previews for the 3D layer load once per inventory revision. The same
-- membership and public buyer eligibility apply to every returned image.
CREATE FUNCTION public.public_park_marks(_view text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM app_private.park_project();
  IF NOT EXISTS (SELECT FROM storage.objects WHERE bucket_id='commercial-sale-logos'
    AND metadata->>'mimetype'='image/webp' AND user_metadata ? 'park_preview_webp') THEN
    RETURN '{}'::jsonb;
  END IF;
  RETURN (WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view)),
    groups AS (SELECT slug,array_agg(entity_id) AS entities FROM members GROUP BY slug),
    identity AS MATERIALIZED (
      SELECT slug, app_private.public_map_sold_company_projection(app_private.park_source(slug),entities) buyers
      FROM groups
    ), images AS (
      SELECT DISTINCT ON (public_key) public_key, p.preview
      FROM members m JOIN identity g USING (slug)
      JOIN public.lot_sale_order_items i ON i.lot_id=m.lot_id
      JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.status='CONFIRMED' AND o.reverted_at IS NULL
      JOIN public.lot_sales s ON s.id=i.sale_id AND s.lot_id=m.lot_id AND s.status='CONFIRMED' AND s.reverted_at IS NULL
      JOIN public.commercial_lots l ON l.id=m.lot_id AND l.project_id=o.project_id AND l.status='SOLD'
        AND l.cession_id IS NULL AND l.commercial_package_role IS NULL
      JOIN storage.objects obj ON obj.bucket_id='commercial-sale-logos' AND obj.name=o.logo_path AND obj.metadata->>'mimetype'='image/webp'
      CROSS JOIN LATERAL (SELECT g.buyers->m.lot_id::text->>'buyerGroupKey' AS public_key) k
      CROSS JOIN LATERAL (SELECT app_private.park_preview_webp(obj.user_metadata->>'park_preview_webp') AS preview) p
      WHERE _view IS NULL AND i.cancelled_at IS NULL AND i.contract_state IN ('SIGNED','LEGACY_UNVERIFIED')
        AND public_key IS NOT NULL AND p.preview IS NOT NULL
      ORDER BY public_key, o.updated_at DESC, o.id, s.id
    ) SELECT coalesce(jsonb_object_agg(public_key,preview),'{}') FROM images);
END $$;

REVOKE ALL ON FUNCTION app_private.public_second_stage(text,jsonb),app_private.public_map_current_offer(jsonb),
  app_private.park_lot_ref(uuid),app_private.park_entity_ref(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.public_park_marks(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_marks(text) TO anon,authenticated;

-- Polls detect compensating updates and unit-rate changes per published lot.
CREATE OR REPLACE FUNCTION app_private.public_map_inventory_revision(
  v_link public.public_map_links, v_entity_ids uuid[], v_companies jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_entity_rev text;
  v_geometry_rev text;
  v_lot_rev text;
  v_pricing_rev text;
  v_project_rev text;
  v_lot_count integer;
BEGIN
  SELECT
    coalesce(md5(count(*)::text || coalesce(max(e.updated_at), 'epoch'::timestamptz)::text), 'none'),
    coalesce(md5(count(g.id)::text || coalesce(max(g.updated_at), 'epoch'::timestamptz)::text
                 || coalesce(sum(g.version), 0)::text), 'none')
    INTO v_entity_rev, v_geometry_rev
  FROM public.map_entities e
  LEFT JOIN public.map_entity_geometries g ON g.entity_id = e.id AND g.is_current = true
  WHERE e.id = ANY(v_entity_ids);

  WITH lot AS (
    SELECT l.id, greatest(l.updated_at, principal.updated_at) AS updated_at, l.official_area_sqm,
           l.commercial_package_role,
           coalesce(principal.status, l.status) AS status, s.buyer_name, s.buyer_trade_name, s.created_at AS sale_updated_at
      FROM public.commercial_lots l
      LEFT JOIN public.commercial_lots principal ON principal.id = l.commercial_package_principal_lot_id
      LEFT JOIN public.lot_sales s ON s.lot_id = l.id AND s.status = 'CONFIRMED' AND l.commercial_package_role IS NULL
     WHERE l.entity_id = ANY(v_entity_ids)
       AND l.archived_at IS NULL
  )
  SELECT count(*) FILTER (WHERE commercial_package_role IS DISTINCT FROM 'COMPONENT')::integer,
         coalesce(md5(count(*)::text
                      || coalesce(max(updated_at), 'epoch'::timestamptz)::text
                      || coalesce(max(sale_updated_at), 'epoch'::timestamptz)::text
                      || coalesce(sum(official_area_sqm), 0)::text
                      || coalesce(string_agg(concat_ws(':', id, status, buyer_name, buyer_trade_name), '|' ORDER BY id), '')), 'none')
    INTO v_lot_count, v_lot_rev
  FROM lot;

  IF v_companies IS NOT NULL THEN
    v_lot_rev := md5(v_lot_rev || ':' || v_companies::text);
  END IF;

  SELECT coalesce(md5(count(*)::text
                      || coalesce(string_agg(concat_ws('/',p.lot_id,p.resolution_status,p.segunda_total,p.segunda_price_per_sqm),
                           ',' ORDER BY p.lot_id), '')), 'none')
    INTO v_pricing_rev
  FROM public.commercial_lot_pricing_2028 p
  JOIN public.commercial_lots l ON l.id = p.lot_id AND l.archived_at IS NULL
  -- The pricing view's entity_id is the same canonical commercial_lots row.
  -- Push the authorized bound into the view before its two-stage tariff window.
  WHERE p.entity_id = ANY(v_entity_ids) AND l.entity_id = ANY(v_entity_ids) AND l.commercial_package_role IS NULL
    AND l.cession_id IS NULL AND l.status='AVAILABLE';

  SELECT coalesce(md5(pr.active_version::text || coalesce(pr.reference_revision, '-')
                      || coalesce(pr.updated_at, 'epoch'::timestamptz)::text), 'none')
    INTO v_project_rev
  FROM public.map_projects pr
  WHERE pr.id = v_link.project_id;

  RETURN jsonb_build_object(
    'slug', v_link.slug,
    'revision', md5(concat_ws('|', v_entity_rev, v_geometry_rev, v_lot_rev, v_pricing_rev, v_project_rev)),
    'entityRevision', v_entity_rev,
    'geometryRevision', v_geometry_rev,
    'lotRevision', v_lot_rev,
    'pricingRevision', v_pricing_rev,
    'projectRevision', v_project_rev,
    'lotCount', v_lot_count,
    'serverTime', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
END;
$function$;
