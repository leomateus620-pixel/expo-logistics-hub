SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261204063000'));
-- >>> canonical-begin 20261204063000
-- Portal do Mapa para presidências (2028): planta física do parque para orientação (mapa padrão).
-- Idempotente; cria apenas public.president_map_park_context. Não altera recorte, inventário, ficha,
-- vínculos, permissões, políticas ou dados. Não é inventário comercial: lotes, módulos internos e
-- pontos comerciais ficam de fora; os lotes da própria comissão seguem em president_map_inventory.

CREATE OR REPLACE FUNCTION public.president_map_park_context(
  p_org_id uuid, p_project_id uuid, p_slug text, p_known_revision text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_revision text; v_ids uuid[]; v_gids uuid[]; v_entity_sig text; v_layer_sig text;
  v_layers jsonb; v_entities jsonb;
BEGIN
  -- Reautoriza em toda chamada, inclusive quando a revisão coincide (42501 sem vínculo válido).
  PERFORM app_private.president_map_authorize(p_org_id, p_project_id, p_slug);

  -- Recorte físico: lista positiva de classificações de orientação, nunca vendáveis, ativas e com
  -- polígono corrente. SELLABLE_LOT, INTERNAL_STAND, FOOD_POINT e OTHER ficam de fora por construção.
  SELECT coalesce(array_agg(k.id), '{}'::uuid[]), coalesce(array_agg(k.gid), '{}'::uuid[]),
         coalesce(string_agg(k.sig, ';' ORDER BY k.id), '')
  INTO v_ids, v_gids, v_entity_sig
  FROM (
    SELECT e.id, g.id AS gid,
      concat_ws(',', e.id::text, extract(epoch FROM e.updated_at)::text, coalesce(e.layer_id::text, '-'),
        coalesce(e.parent_entity_id::text, '-'), e.classification,
        md5(concat_ws(chr(31), coalesce(e.public_identifier, ''), coalesce(e.name, ''))),
        g.id::text, g.version::text, coalesce(extract(epoch FROM g.updated_at)::text, '-'),
        coalesce(g.elevation::text, '-'), coalesce(g.extrusion_height::text, '-'),
        coalesce(g.rotation::text, '-')) AS sig
    FROM public.map_entities e
    JOIN LATERAL (
      SELECT mg.id, mg.version, mg.updated_at, mg.elevation, mg.extrusion_height, mg.rotation,
             mg.geometry->>'type' AS gtype, jsonb_typeof(mg.geometry->'coordinates') AS ctype
      FROM public.map_entity_geometries mg
      WHERE mg.entity_id = e.id AND mg.project_id = p_project_id AND mg.is_current
      ORDER BY mg.version DESC LIMIT 1) g ON g.gtype = 'Polygon' AND g.ctype = 'array'
    WHERE e.project_id = p_project_id
      AND e.is_archived IS NOT TRUE
      AND e.is_sellable IS NOT TRUE
      AND e.classification IN (
        'QUADRA', 'PAVILION', 'BUILDING', 'RESTAURANT', 'FOOD_AREA', 'EVENT_VENUE', 'RESTROOM',
        'CHEMICAL_RESTROOM', 'GATE', 'PARKING', 'ROAD', 'PEDESTRIAN_PATH', 'GREEN_AREA', 'TREE',
        'WATER', 'ADMINISTRATION', 'SECURITY', 'EMERGENCY', 'SERVICE', 'ATTRACTION',
        'LIVESTOCK_AREA', 'RURAL_EXHIBITION', 'RESTRICTED_AREA', 'LANDMARK')
  ) k;

  -- Só as camadas usadas pelas entidades devolvidas.
  SELECT coalesce(string_agg(concat_ws(',', l.id::text, extract(epoch FROM l.updated_at)::text, l.layer_key,
      md5(concat_ws(chr(31), coalesce(l.name, ''), coalesce(l.color, ''))), coalesce(l.opacity::text, '-'),
      coalesce(l.is_visible::text, '-'), coalesce(l.sort_order::text, '-')), ';' ORDER BY l.id), '')
  INTO v_layer_sig
  FROM public.map_layers l
  WHERE l.project_id = p_project_id
    AND l.id IN (SELECT e.layer_id FROM public.map_entities e WHERE e.id = ANY (v_ids));

  -- Assinatura leve: IDs, carimbos, versões e campos da lista permitida; nenhuma coordenada é montada.
  v_revision := md5(concat_ws('|', 'park-v1', p_project_id::text, v_layer_sig, v_entity_sig));

  IF p_known_revision IS NOT NULL AND p_known_revision = v_revision THEN
    RETURN jsonb_build_object('revision', v_revision, 'layers', NULL::jsonb, 'entities', NULL::jsonb);
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'key', l.layer_key, 'name', l.name, 'color', l.color, 'opacity', l.opacity,
      'visible', l.is_visible, 'sort', l.sort_order) ORDER BY l.sort_order, l.id), '[]'::jsonb)
  INTO v_layers
  FROM public.map_layers l
  WHERE l.project_id = p_project_id
    AND l.id IN (SELECT e.layer_id FROM public.map_entities e WHERE e.id = ANY (v_ids));

  -- Lista permitida de campos; sem metadata, situação, lote, preço, comprador ou anotações.
  -- parent_id só aparece quando o pai também faz parte da planta devolvida.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'identifier', e.public_identifier, 'label', e.name,
      'classification', e.classification, 'layer_id', e.layer_id,
      'parent_id', CASE WHEN e.parent_entity_id = ANY (v_ids) THEN e.parent_entity_id END,
      'geometry', jsonb_build_object('type', 'Polygon', 'coordinates', g.geometry->'coordinates'),
      'elevation', g.elevation, 'height', g.extrusion_height, 'rotation', g.rotation)
      ORDER BY e.public_identifier, e.id), '[]'::jsonb)
  INTO v_entities
  FROM public.map_entities e
  JOIN public.map_entity_geometries g ON g.entity_id = e.id AND g.id = ANY (v_gids)
  WHERE e.id = ANY (v_ids) AND e.project_id = p_project_id;

  RETURN jsonb_build_object('revision', v_revision, 'layers', v_layers, 'entities', v_entities);
END $fn$;

REVOKE ALL ON FUNCTION public.president_map_park_context(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.president_map_park_context(uuid, uuid, text, text) TO authenticated;
-- <<< canonical-end 20261204063000
DO $register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261204063000' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261204063000';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_fn constant regprocedure := 'public.president_map_park_context(uuid,uuid,text,text)'::regprocedure;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));
  IF length(v_canonical) < 3000 OR strpos(v_canonical, 'president_map_park_context') = 0 THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_INCOMPLETE';
  END IF;
  IF has_function_privilege('anon', v_fn, 'EXECUTE')
     OR NOT has_function_privilege('authenticated', v_fn, 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v_fn AND a.grantee = 0) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED grants';
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261204063000', 'president_map_park_context', ARRAY[v_canonical]
  WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261204063000');
END $register$;