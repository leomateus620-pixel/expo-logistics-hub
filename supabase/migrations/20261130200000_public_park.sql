-- The park has its own release switch and a reviewed snapshot of lot UUIDs.
-- Dedicated links can narrow the snapshot at read time. They never expand it.
CREATE TABLE app_private.park_publication (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  project_id uuid NOT NULL REFERENCES public.map_projects(id),
  active boolean NOT NULL DEFAULT false
);
CREATE TABLE app_private.park_scopes (
  slug text PRIMARY KEY,
  link_id uuid NOT NULL UNIQUE REFERENCES public.public_map_links(id),
  pavilion_id uuid REFERENCES public.map_entities(id),
  approved_lots uuid[] NOT NULL CHECK (cardinality(approved_lots) > 0),
  active boolean NOT NULL DEFAULT false
);
CREATE TABLE app_private.park_visits (
  day date NOT NULL, scope text NOT NULL,
  event text NOT NULL CHECK (event IN ('visit','map_ready','list_ready','detail')),
  total bigint NOT NULL, PRIMARY KEY (day, scope, event)
);
REVOKE ALL ON app_private.park_publication, app_private.park_scopes, app_private.park_visits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION app_private.park_project() RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE project uuid;
BEGIN
  SELECT project_id INTO project FROM app_private.park_publication WHERE active;
  IF project IS NULL THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  RETURN project;
END $$;

CREATE VIEW app_private.park_active_scopes AS
SELECT s.slug, s.link_id, s.pavilion_id, s.approved_lots, k.scope_kind, k.scope_key, k.project_id, k.org_id
FROM app_private.park_publication p
JOIN public.public_map_links k ON k.project_id=p.project_id AND k.is_active AND k.revoked_at IS NULL
  AND (k.expires_at IS NULL OR k.expires_at > now())
JOIN app_private.park_scopes s ON s.link_id=k.id AND s.slug=k.slug AND s.active
WHERE p.active AND (
  (s.pavilion_id IS NOT NULL AND k.scope_kind='PAVILION' AND EXISTS (
    SELECT 1 FROM public.map_entities e WHERE e.id=s.pavilion_id AND e.project_id=p.project_id
    AND NOT e.is_archived AND e.classification='PAVILION' AND e.public_identifier=k.scope_key))
  OR (s.pavilion_id IS NULL AND (
    (k.slug='espaco-automovel' AND k.scope_kind='ENTITY_SET') OR
    (k.slug='exporural' AND k.scope_kind='SEGMENT' AND k.scope_key='exporural') OR
    (k.slug='industria-comercio-servicos-externo' AND k.scope_kind='SEGMENT_EXTERNAL' AND k.scope_key='industria-comercio-servicos')
  ))
);
REVOKE ALL ON app_private.park_active_scopes FROM PUBLIC,anon,authenticated;

-- Partition by the owning pavilion before resolving exterior overlaps.
-- A query for one external sector must still use the precedence of the whole union.
CREATE FUNCTION app_private.park_members(_view text)
RETURNS TABLE(slug text, lot_id uuid, entity_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH scopes AS MATERIALIZED (
    SELECT s.slug,s.link_id,s.project_id,s.pavilion_id,s.approved_lots
    FROM app_private.park_active_scopes s
    WHERE (s.pavilion_id IS NOT NULL AND s.slug=_view) OR
      (s.pavilion_id IS NULL AND NOT EXISTS (
        SELECT 1 FROM app_private.park_scopes inside WHERE inside.slug=_view AND inside.pavilion_id IS NOT NULL))
  ), approved AS MATERIALIZED (
    SELECT s.slug,s.project_id,s.pavilion_id,unnest(s.approved_lots) AS lot_id FROM scopes s
  ), authorized AS MATERIALIZED (
    -- Execute the dedicated scope resolver once per selected scope, before
    -- joining its rows to the reviewed commercial IDs.
    SELECT s.slug,m.entity_id FROM scopes s
    CROSS JOIN LATERAL public.public_map_scope_entity_ids(s.link_id) m
  ), eligible AS (
    SELECT s.slug,l.id AS lot_id,e.id AS entity_id,
      row_number() OVER (PARTITION BY l.id ORDER BY
        CASE WHEN s.pavilion_id IS NOT NULL THEN 0 WHEN s.slug='espaco-automovel' THEN 1
             WHEN s.slug='industria-comercio-servicos-externo' THEN 2 ELSE 3 END,s.slug) AS priority
    FROM approved s
    JOIN public.commercial_lots l ON l.id=s.lot_id AND l.project_id=s.project_id AND l.archived_at IS NULL
    JOIN authorized m ON m.slug=s.slug AND m.entity_id=l.entity_id
    JOIN public.map_entities e ON e.id=m.entity_id AND e.project_id=s.project_id AND NOT e.is_archived
    LEFT JOIN public.map_entities owner ON owner.id=e.parent_entity_id
    WHERE (s.pavilion_id IS NULL AND e.classification='SELLABLE_LOT'
        AND e.metadata->>'pavilionPublicIdentifier' IS NULL AND owner.classification IS DISTINCT FROM 'PAVILION')
      OR (s.pavilion_id IS NOT NULL AND e.parent_entity_id=s.pavilion_id AND e.classification IN ('INTERNAL_STAND','FOOD_POINT'))
  )
  SELECT slug,lot_id,entity_id FROM eligible WHERE priority=1 AND (_view IS NULL OR slug=_view)
$$;

-- Supply only the identity fields required by the shared projection/revision helpers.
CREATE FUNCTION app_private.park_source(_slug text) RETURNS public.public_map_links
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE source public.public_map_links;
BEGIN
  SELECT link_id,org_id,project_id,slug,scope_key,scope_kind
    INTO source.id,source.org_id,source.project_id,source.slug,source.scope_key,source.scope_kind
  FROM app_private.park_active_scopes WHERE slug=_slug;
  RETURN source;
END $$;

CREATE FUNCTION public.public_park_manifest(_view text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  project uuid := app_private.park_project();
  source public.public_map_links;
  ids uuid[];
  access_stamp text;
  companies jsonb;
  geometry_stamp text;
  scopes jsonb;
  allowed boolean;
BEGIN
  SELECT coalesce(jsonb_agg(slug ORDER BY slug),'[]') INTO scopes FROM app_private.park_active_scopes;
  allowed := _view IS NULL OR scopes ? _view;
  WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view)),
    groups AS (SELECT slug,array_agg(entity_id) AS entities FROM members GROUP BY slug)
  SELECT ARRAY(SELECT entity_id FROM members), md5(coalesce((SELECT string_agg(concat_ws('/',slug,lot_id,entity_id),',' ORDER BY lot_id) FROM members),'')),
    (SELECT jsonb_object_agg(slug,app_private.public_map_sold_company_projection(app_private.park_source(slug),entities)) FROM groups)
  INTO ids,access_stamp,companies;
  source.project_id := project;
  SELECT md5(coalesce(string_agg(concat_ws('/',e.id,e.updated_at,g.version,g.updated_at),',' ORDER BY e.id),'')) INTO geometry_stamp
  FROM public.map_entities e JOIN public.map_entity_geometries g ON g.entity_id=e.id AND g.is_current
  WHERE e.project_id=project AND NOT e.is_archived AND
    (e.id=ANY(ids) OR e.id IN (SELECT pavilion_id FROM app_private.park_active_scopes WHERE slug=_view) OR (_view IS NULL AND e.metadata->>'pavilionPublicIdentifier' IS NULL AND e.classification NOT IN ('INTERNAL_STAND','SELLABLE_LOT','FOOD_POINT')));
  RETURN jsonb_build_object('scopes',scopes,'allowed',allowed,'access',access_stamp,
    'geometry',geometry_stamp,'revision', CASE WHEN cardinality(ids)>0 THEN
      (app_private.public_map_inventory_revision(source,ids,companies)->>'revision') ELSE '' END);
END $$;

-- Summary and detail share membership and the same public overlays. The list
-- deliberately defers infrastructure and the two stages of pricing to the sheet.
CREATE FUNCTION public.public_park_inventory(_view text DEFAULT NULL, _lot uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE project uuid := app_private.park_project(); result jsonb;
BEGIN
  IF (_view IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_private.park_active_scopes WHERE slug=_view))
    OR (_lot IS NOT NULL AND _view IS NULL) THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view)),
  grouped AS (SELECT slug,array_agg(entity_id) AS entities FROM members GROUP BY slug),
  identities AS MATERIALIZED (
    SELECT g.*, app_private.public_map_sold_company_projection(app_private.park_source(g.slug),g.entities) AS buyers
    FROM grouped g
  ),
  projected AS (
    SELECT m.slug, l.id, jsonb_strip_nulls(jsonb_build_object(
      'scope',m.slug,'id',l.id,'entityId',e.id,'publicIdentifier',l.public_identifier,
      'block',l.block,'lotNumber',l.lot_number,'levelLabel',l.level_label,'displayName',l.display_name,'officialAreaSqm',l.official_area_sqm,
      'commercialUnit',l.commercial_unit,'availability',public.public_map_lot_availability(l.status::text),
      'cell',CASE WHEN e.classification='INTERNAL_STAND' AND e.metadata->>'pavilionModuleKey' ~ '^B[0-9]+:module:[0-9]{3}$'
        THEN e.metadata->>'pavilionModuleKey' END,
      'buyerName',CASE WHEN i.buyers IS NULL AND l.status='SOLD' AND l.commercial_package_role IS NULL AND l.cession_id IS NULL
        THEN public.commercial_buyer_display_name(s.buyer_trade_name,s.buyer_name) END
    )) || CASE WHEN l.commercial_package_role IS NULL AND l.cession_id IS NULL THEN coalesce(i.buyers->l.id::text,'{}') ELSE '{}'::jsonb END ||
    CASE WHEN _lot IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
      'isCorner',l.is_corner,'isCovered',l.is_covered,'hasWater',l.has_water,'hasElectricity',l.has_electricity,
      'hasInternet',l.has_internet,'infrastructure',coalesce(to_jsonb(l.infrastructure),'[]'),
      'pricing',CASE WHEN p.resolution_status='OK' AND l.commercial_package_role IS NULL AND l.cession_id IS NULL
        THEN jsonb_build_object('resolutionStatus','OK','renovacaoPricePerSqm',p.renovacao_price_per_sqm,
          'renovacaoTotal',p.renovacao_total,'renovacaoRuleLabel',p.renovacao_rule_label,
          'segundaPricePerSqm',p.segunda_price_per_sqm,'segundaTotal',p.segunda_total,'segundaRuleLabel',p.segunda_rule_label)
        ELSE jsonb_build_object('resolutionStatus','SEM_REGRA') END
    ) END || app_private.public_map_package_projection(l.id,l.commercial_package_role,l.commercial_package_principal_lot_id,i.entities)
      || app_private.public_cession_projection(l.cession_id) AS dto
    FROM members m JOIN identities i USING (slug)
    JOIN public.commercial_lots l ON l.id=m.lot_id JOIN public.map_entities e ON e.id=m.entity_id
    LEFT JOIN LATERAL (SELECT s.buyer_name,s.buyer_trade_name FROM public.lot_sales s WHERE s.lot_id=l.id
      AND s.status='CONFIRMED' AND s.reverted_at IS NULL AND i.buyers IS NULL AND l.status='SOLD'
      AND l.commercial_package_role IS NULL ORDER BY s.created_at DESC,s.id LIMIT 1) s ON true
    LEFT JOIN public.commercial_lot_pricing_2028 p ON _lot IS NOT NULL AND p.lot_id=_lot AND p.lot_id=l.id
    WHERE _lot IS NULL OR l.id=_lot
  )
  SELECT coalesce(jsonb_agg(CASE WHEN _lot IS NULL THEN dto-'pricing' ELSE dto END ORDER BY slug,id),'[]') INTO result FROM projected;
  IF _lot IS NOT NULL AND jsonb_array_length(result)<>1 THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  RETURN CASE WHEN _lot IS NULL THEN result ELSE result->0 END;
END $$;

CREATE FUNCTION public.public_park_geometry(_view text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE project uuid := app_private.park_project();
BEGIN
  IF _view IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_private.park_active_scopes WHERE slug=_view AND pavilion_id IS NOT NULL)
    THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  RETURN (WITH members AS MATERIALIZED (SELECT * FROM app_private.park_members(_view))
    SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'kind',e.classification,'rings',rings.coords,'height',g.extrusion_height,
      'id',coalesce(m.entity_id::text,s.pavilion_id::text,'context:'||e.public_identifier),
      'code',e.public_identifier,'scope',m.slug,'elevation',nullif(g.elevation,0),'rotation',nullif(g.rotation,0),
      'parent',CASE WHEN _view IS NOT NULL AND m.entity_id IS NOT NULL THEN e.parent_entity_id END,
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

-- Only the image proxy can obtain a storage key, for one still-authorized lot.
CREATE FUNCTION public.public_park_logo_object(_view text,_lot uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT o.logo_path FROM app_private.park_members(_view) m JOIN public.commercial_lots l ON l.id=m.lot_id
  JOIN public.lot_sale_order_items i ON i.lot_id=l.id AND i.cancelled_at IS NULL AND i.contract_state IN ('SIGNED','LEGACY_UNVERIFIED')
  JOIN public.lot_sales s ON s.id=i.sale_id AND s.lot_id=l.id AND s.status='CONFIRMED' AND s.reverted_at IS NULL
  JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=l.project_id AND o.status='CONFIRMED' AND o.reverted_at IS NULL
  WHERE m.slug=_view AND m.lot_id=_lot AND l.status='SOLD' AND l.cession_id IS NULL AND l.commercial_package_role IS NULL
    AND o.logo_path IS NOT NULL AND (
      EXISTS (SELECT 1 FROM app_private.park_active_scopes approved WHERE approved.slug=m.slug AND approved.pavilion_id IS NOT NULL)
      OR (app_private.public_map_sold_company_projection(app_private.park_source(m.slug),ARRAY[m.entity_id])
          ->m.lot_id::text->>'buyerIdentityEligible')='true')
  ORDER BY s.created_at DESC,s.id LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.public_park_logo_object(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.public_park_logo_object(text,uuid) TO service_role;

CREATE FUNCTION public.public_park_track(_view text,_event text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM app_private.park_project();
  IF _event NOT IN ('visit','map_ready','list_ready','detail') OR _event IS NULL
    OR (_view IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_private.park_active_scopes WHERE slug=_view)) THEN RETURN; END IF;
  INSERT INTO app_private.park_visits VALUES (current_date,coalesce(_view,'parque-completo'),_event,1)
    ON CONFLICT (day,scope,event) DO UPDATE SET total=park_visits.total+1;
END $$;
REVOKE ALL ON FUNCTION app_private.park_project(),app_private.park_members(text),app_private.park_source(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.public_park_manifest(text),public.public_park_inventory(text,uuid),public.public_park_geometry(text),public.public_park_track(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_manifest(text),public.public_park_inventory(text,uuid),public.public_park_geometry(text),public.public_park_track(text,text) TO anon,authenticated;
