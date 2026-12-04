SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261204051500'));
-- >>> canonical-begin 20261204051500
-- Ajustes do portal do Mapa para presidências (edição comercial 2028).
-- Idempotente; não altera vínculos, grants de terceiros, políticas ou dados.

DROP FUNCTION IF EXISTS app_private.president_map_scope_lots(uuid, uuid, text);

-- Recorte único de lotes de um portal. Inventário e ficha usam só esta função.
CREATE FUNCTION app_private.president_map_scope_lots(p_project_id uuid, p_segment_id uuid, p_slug text)
RETURNS TABLE (id uuid, entity_id uuid, identifier text, number text, label text, block text, status text,
  area numeric, unit text, group_id uuid, module_key text, cession_id uuid,
  lot_updated_at timestamptz, entity_updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  WITH RECURSIVE roots AS (
    -- Raízes explícitas por UUID, revalidadas como ativas no mesmo projeto.
    SELECT r.id
    FROM app_private.president_map_scope_entities x
    JOIN public.map_entities r ON r.id = x.entity_id AND r.project_id = p_project_id AND r.is_archived IS NOT TRUE
    WHERE p_slug = 'industria-comercio-servicos' AND x.segment_id = p_segment_id AND x.role = 'MODULE_PARENT'
  ), tree AS (
    SELECT r.id AS root_id, r.id AS node_id, ARRAY[r.id] AS path FROM roots r
    UNION ALL
    SELECT t.root_id, c.id, t.path || c.id
    FROM tree t
    JOIN public.map_entities c ON c.parent_entity_id = t.node_id AND c.project_id = p_project_id
      AND c.is_archived IS NOT TRUE
    WHERE c.id <> ALL (t.path) AND cardinality(t.path) < 32
  ), module_roots AS (
    SELECT DISTINCT ON (t.node_id) t.node_id, t.root_id
    FROM tree t
    WHERE t.node_id <> t.root_id
    ORDER BY t.node_id, cardinality(t.path), t.root_id
  ), base AS MATERIALIZED (
    SELECT l.id, l.entity_id, l.public_identifier, l.lot_number, l.display_name, l.block, l.status,
           l.official_area_sqm, coalesce(l.commercial_unit, 'SQUARE_METER') AS unit, l.cession_id,
           l.commercial_package_role, l.commercial_package_principal_lot_id, l.updated_at AS lot_updated_at,
           e.classification, e.parent_entity_id, e.metadata, e.updated_at AS entity_updated_at, mr.root_id
    FROM public.commercial_lots l
    JOIN public.map_entities e ON e.id = l.entity_id AND e.project_id = l.project_id
    LEFT JOIN module_roots mr ON mr.node_id = e.id
    WHERE l.project_id = p_project_id AND l.archived_at IS NULL AND e.is_archived IS NOT TRUE
      AND CASE p_slug
        WHEN 'industria-comercio-servicos' THEN
          (e.classification = 'INTERNAL_STAND' AND mr.root_id IS NOT NULL)
          OR (e.classification <> 'INTERNAL_STAND' AND e.segment_id = p_segment_id
              AND coalesce(l.commercial_unit, 'SQUARE_METER') = 'SQUARE_METER')
        WHEN 'exporural' THEN e.segment_id = p_segment_id
        WHEN 'espaco-automovel' THEN e.segment_id = p_segment_id
        WHEN 'gastronomia' THEN e.segment_id = p_segment_id
          AND l.commercial_unit IN ('FOOD_POINT', 'FIXED_PACKAGE')
        ELSE false
      END
  ), historic_components AS (
    -- Componentes com venda histórica permanecem; o pacote principal deles sai.
    SELECT b.commercial_package_principal_lot_id AS principal_id
    FROM base b
    WHERE b.commercial_package_role = 'COMPONENT' AND b.status IN ('SOLD', 'SALE_OPEN')
      AND b.commercial_package_principal_lot_id IS NOT NULL
  ), kept AS (
    SELECT b.*,
      CASE
        WHEN p_slug = 'industria-comercio-servicos' AND b.classification = 'INTERNAL_STAND' THEN b.root_id
        WHEN p_slug = 'gastronomia' AND b.unit = 'FIXED_PACKAGE' THEN
          -- Sem âncora cadastrada o pacote fica sem contexto; não há fallback para o próprio lote.
          CASE WHEN b.metadata->>'commercialPackageAnchorEntityId'
                 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
               THEN (b.metadata->>'commercialPackageAnchorEntityId')::uuid END
        ELSE b.parent_entity_id
      END AS group_candidate
    FROM base b
    WHERE p_slug <> 'gastronomia'
      OR ((b.commercial_package_role IS DISTINCT FROM 'COMPONENT' OR b.status IN ('SOLD', 'SALE_OPEN'))
          AND NOT EXISTS (SELECT 1 FROM historic_components h WHERE h.principal_id = b.id))
  )
  SELECT k.id, k.entity_id, k.public_identifier, k.lot_number, k.display_name, k.block,
    CASE WHEN k.cession_id IS NOT NULL THEN 'CEDED' ELSE k.status END,
    CASE WHEN k.unit = 'SQUARE_METER' THEN k.official_area_sqm
         WHEN k.official_area_sqm > 0 THEN k.official_area_sqm END,
    k.unit, g.id,
    CASE WHEN k.classification = 'INTERNAL_STAND' THEN k.metadata->>'pavilionModuleKey' END,
    k.cession_id, k.lot_updated_at, k.entity_updated_at
  FROM kept k
  LEFT JOIN public.map_entities g ON g.id = k.group_candidate AND g.project_id = p_project_id
    AND g.is_archived IS NOT TRUE;
$fn$;

CREATE OR REPLACE FUNCTION public.president_map_inventory(
  p_org_id uuid, p_project_id uuid, p_slug text, p_known_revision text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_segment uuid; v_lots jsonb; v_contexts jsonb; v_revision text;
BEGIN
  v_segment := app_private.president_map_authorize(p_org_id, p_project_id, p_slug);

  -- Assinatura leve do recorte: só IDs, carimbos e versões; nenhuma geometria é lida.
  WITH scoped AS MATERIALIZED (
    SELECT s.id, s.entity_id, s.group_id, s.lot_updated_at, s.entity_updated_at
    FROM app_private.president_map_scope_lots(p_project_id, v_segment, p_slug) s
  )
  SELECT md5(concat_ws('|', 'v2', p_slug, v_segment::text,
    (SELECT coalesce(string_agg(concat_ws(',', s.id::text,
        extract(epoch FROM s.lot_updated_at)::text, extract(epoch FROM s.entity_updated_at)::text,
        coalesce(s.group_id::text, '-'), coalesce(g.id::text, '-'), coalesce(g.version::text, '-'),
        coalesce(extract(epoch FROM g.updated_at)::text, '-')), ';' ORDER BY s.id), '')
     FROM scoped s
     LEFT JOIN LATERAL (
       SELECT mg.id, mg.version, mg.updated_at FROM public.map_entity_geometries mg
       WHERE mg.entity_id = s.entity_id AND mg.project_id = p_project_id AND mg.is_current
       ORDER BY mg.version DESC LIMIT 1) g ON true),
    (SELECT coalesce(string_agg(concat_ws(',', e.id::text, extract(epoch FROM e.updated_at)::text,
        coalesce(g.id::text, '-'), coalesce(g.version::text, '-'),
        coalesce(extract(epoch FROM g.updated_at)::text, '-')), ';' ORDER BY e.id), '')
     FROM public.map_entities e
     LEFT JOIN LATERAL (
       SELECT mg.id, mg.version, mg.updated_at FROM public.map_entity_geometries mg
       WHERE mg.entity_id = e.id AND mg.project_id = p_project_id AND mg.is_current
       ORDER BY mg.version DESC LIMIT 1) g ON true
     WHERE e.id IN (SELECT s.group_id FROM scoped s WHERE s.group_id IS NOT NULL))))
  INTO v_revision;

  IF p_known_revision IS NOT NULL AND p_known_revision = v_revision THEN
    RETURN jsonb_build_object('revision', v_revision, 'lots', NULL::jsonb, 'contexts', NULL::jsonb);
  END IF;

  WITH scoped AS MATERIALIZED (
    SELECT * FROM app_private.president_map_scope_lots(p_project_id, v_segment, p_slug)
  )
  SELECT
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'entity_id', s.entity_id, 'identifier', s.identifier, 'number', s.number,
        'label', s.label, 'block', s.block, 'status', s.status, 'area', s.area, 'unit', s.unit,
        'group_id', s.group_id, 'module_key', s.module_key,
        'geometry', CASE WHEN g.geometry->>'type' = 'Polygon' AND jsonb_typeof(g.geometry->'coordinates') = 'array'
          THEN jsonb_build_object('type', 'Polygon', 'coordinates', g.geometry->'coordinates') END
      ) ORDER BY s.identifier, s.id)
      FROM scoped s
      LEFT JOIN LATERAL (
        SELECT mg.geometry FROM public.map_entity_geometries mg
        WHERE mg.entity_id = s.entity_id AND mg.project_id = p_project_id AND mg.is_current
        ORDER BY mg.version DESC LIMIT 1) g ON true
    ), '[]'::jsonb),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id, 'identifier', e.public_identifier, 'label', e.name,
        'kind', CASE WHEN p_slug = 'gastronomia' THEN 'structure'
                     WHEN e.classification = 'PAVILION' THEN 'pavilion'
                     WHEN e.classification = 'QUADRA' THEN 'block'
                     ELSE 'structure' END,
        'geometry', CASE WHEN g.geometry->>'type' = 'Polygon' AND jsonb_typeof(g.geometry->'coordinates') = 'array'
          THEN jsonb_build_object('type', 'Polygon', 'coordinates', g.geometry->'coordinates') END
      ) ORDER BY e.public_identifier, e.id)
      FROM public.map_entities e
      LEFT JOIN LATERAL (
        SELECT mg.geometry FROM public.map_entity_geometries mg
        WHERE mg.entity_id = e.id AND mg.project_id = p_project_id AND mg.is_current
        ORDER BY mg.version DESC LIMIT 1) g ON true
      WHERE e.id IN (SELECT s.group_id FROM scoped s WHERE s.group_id IS NOT NULL)
    ), '[]'::jsonb)
  INTO v_lots, v_contexts;

  RETURN jsonb_build_object('revision', v_revision, 'lots', v_lots, 'contexts', v_contexts);
END $fn$;

REVOKE ALL ON FUNCTION app_private.president_map_scope_lots(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.president_map_inventory(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.president_map_inventory(uuid, uuid, text, text) TO authenticated;
-- <<< canonical-end 20261204051500
DO $register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261204051500' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261204051500';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));
  IF length(v_canonical) < 5000 OR strpos(v_canonical, 'WITH RECURSIVE') = 0 THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_INCOMPLETE';
  END IF;
  IF to_regprocedure('app_private.president_map_scope_lots(uuid,uuid,text)') IS NULL
     OR to_regprocedure('public.president_map_inventory(uuid,uuid,text,text)') IS NULL
     OR to_regprocedure('public.president_map_detail(uuid,uuid,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED functions';
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261204051500', 'president_map_portal_refine', ARRAY[v_canonical]
  WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261204051500');
END $register$;