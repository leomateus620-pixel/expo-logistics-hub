SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261204053000'));
DO $pre$
BEGIN
  -- Só substitui a versão aplicada pela migração 20261204051500 (ou a própria, se já aplicada).
  IF (SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = to_regprocedure('public.president_map_inventory(uuid,uuid,text,text)'))
       IS DISTINCT FROM 'd4cc55a60057836eb0c9520f438bf6dc'
     AND NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261204053000') THEN
    RAISE EXCEPTION 'PRECONDITION_FAILED president_map_inventory';
  END IF;
END $pre$;
-- >>> canonical-begin 20261204053000
-- Portal do Mapa para presidências (2028): área cartográfica das estruturas e posição dos pontos,
-- exclusivamente no recorte de Gastronomia. Idempotente; só substitui public.president_map_inventory.
-- Não altera recorte, ficha, vínculos, permissões, políticas ou dados.

CREATE OR REPLACE FUNCTION public.president_map_inventory(
  p_org_id uuid, p_project_id uuid, p_slug text, p_known_revision text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_segment uuid; v_lots jsonb; v_contexts jsonb; v_revision text;
  v_gastro boolean; v_cal_id uuid; v_cal_version integer; v_cal_status text; v_cal_scale numeric;
  v_cal_sig text; v_scale numeric;
BEGIN
  v_segment := app_private.president_map_authorize(p_org_id, p_project_id, p_slug);
  v_gastro := p_slug = 'gastronomia';

  IF v_gastro THEN
    -- Calibração vigente = a de maior versão do projeto. Só vale se ela própria estiver VALIDATED
    -- com escala positiva; uma versão anterior nunca é reaproveitada.
    SELECT c.id, c.version, c.status, c.map_units_per_meter
    INTO v_cal_id, v_cal_version, v_cal_status, v_cal_scale
    FROM public.map_calibrations c
    WHERE c.project_id = p_project_id
    ORDER BY c.version DESC, c.created_at DESC, c.id DESC LIMIT 1;
    IF v_cal_status = 'VALIDATED' AND v_cal_scale > 0 THEN v_scale := v_cal_scale; END IF;
    v_cal_sig := concat_ws(',', 'cal', coalesce(v_cal_id::text, '-'), coalesce(v_cal_version::text, '-'),
      coalesce(v_cal_status, '-'), coalesce(v_cal_scale::text, '-'));
  END IF;

  -- Assinatura leve do recorte: só IDs, carimbos e versões; nenhuma geometria é lida.
  -- v_cal_sig é nulo fora de Gastronomia e concat_ws o ignora: as demais revisões não mudam.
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
     WHERE e.id IN (SELECT s.group_id FROM scoped s WHERE s.group_id IS NOT NULL)),
    v_cal_sig))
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
      ) || CASE WHEN v_gastro THEN jsonb_build_object('marker',
          -- Posição própria do ponto no parque: [x, z] de um trio numérico [x, y, z].
          CASE WHEN jsonb_typeof(me.metadata->'gastronomyMarkerPosition') = 'array' THEN
            CASE WHEN jsonb_array_length(me.metadata->'gastronomyMarkerPosition') = 3
                  AND jsonb_typeof(me.metadata->'gastronomyMarkerPosition'->0) = 'number'
                  AND jsonb_typeof(me.metadata->'gastronomyMarkerPosition'->1) = 'number'
                  AND jsonb_typeof(me.metadata->'gastronomyMarkerPosition'->2) = 'number'
                 THEN jsonb_build_array(me.metadata->'gastronomyMarkerPosition'->0,
                                        me.metadata->'gastronomyMarkerPosition'->2) END
          END)
        ELSE '{}'::jsonb END
      ORDER BY s.identifier, s.id)
      FROM scoped s
      LEFT JOIN public.map_entities me ON v_gastro AND me.id = s.entity_id AND me.project_id = p_project_id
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
      ) || CASE WHEN v_gastro THEN jsonb_build_object('footprint_sqm',
          -- Área cartográfica do polígono corrente (furos descontados) em m²; não é área de venda.
          CASE WHEN v_scale > 0 AND g.native_geometry IS NOT NULL AND g.geometry->>'type' = 'Polygon' THEN
            CASE WHEN extensions.GeometryType(g.native_geometry) = 'POLYGON'
                  AND extensions.ST_IsValid(g.native_geometry)
                  AND extensions.ST_Area(g.native_geometry) > 0
                 THEN round((extensions.ST_Area(g.native_geometry)::numeric / (v_scale * v_scale)), 2) END
          END)
        ELSE '{}'::jsonb END
      ORDER BY e.public_identifier, e.id)
      FROM public.map_entities e
      LEFT JOIN LATERAL (
        SELECT mg.geometry, mg.native_geometry FROM public.map_entity_geometries mg
        WHERE mg.entity_id = e.id AND mg.project_id = p_project_id AND mg.is_current
        ORDER BY mg.version DESC LIMIT 1) g ON true
      WHERE e.id IN (SELECT s.group_id FROM scoped s WHERE s.group_id IS NOT NULL)
    ), '[]'::jsonb)
  INTO v_lots, v_contexts;

  RETURN jsonb_build_object('revision', v_revision, 'lots', v_lots, 'contexts', v_contexts);
END $fn$;
-- <<< canonical-end 20261204053000
DO $register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261204053000' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261204053000';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_acl text;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));
  IF length(v_canonical) < 5000 OR strpos(v_canonical, 'footprint_sqm') = 0 THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_INCOMPLETE';
  END IF;
  -- Recorte e ficha permanecem como estavam; nenhuma permissão nova.
  IF (SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = to_regprocedure('app_private.president_map_scope_lots(uuid,uuid,text)'))
       IS DISTINCT FROM '711cd3a4203c5ff54177c29463b670e2'
     OR (SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = to_regprocedure('public.president_map_detail(uuid,uuid,text,uuid)'))
       IS DISTINCT FROM 'a7307d48adca0e860f8555d205ce2c3b' THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED scope or detail changed';
  END IF;
  SELECT p.proacl::text INTO v_acl FROM pg_proc p
  WHERE p.oid = to_regprocedure('public.president_map_inventory(uuid,uuid,text,text)');
  IF v_acl IS DISTINCT FROM '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}' THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED grants %', v_acl;
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261204053000', 'president_map_gastronomy_footprint', ARRAY[v_canonical]
  WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261204053000');
END $register$;