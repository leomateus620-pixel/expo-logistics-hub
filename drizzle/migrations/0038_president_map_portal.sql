SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261204050000'));
-- >>> canonical-begin 20261204050000
-- Portal do Mapa para presidências de comissão — edição comercial 2028.
-- Idempotente: reexecutar não recria vínculos revogados nem altera acessos existentes.
-- Nenhuma capability (map.view, map.analytics.view, segmento) é concedida aqui.

CREATE SCHEMA IF NOT EXISTS app_private;

CREATE TABLE IF NOT EXISTS app_private.president_map_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.map_projects(id) ON DELETE CASCADE,
  segment_id uuid NOT NULL REFERENCES public.map_segments(id) ON DELETE CASCADE,
  commission_id uuid NOT NULL REFERENCES public.commissions(id) ON DELETE CASCADE,
  responsible_id uuid NOT NULL REFERENCES public.commission_responsibles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  edition integer NOT NULL DEFAULT 2028 CHECK (edition = 2028),
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid,
  revoked_at timestamptz,
  revoked_by uuid,
  revocation_reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS president_map_assignments_active_portal_key
  ON app_private.president_map_assignments (project_id, segment_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS president_map_assignments_user_idx
  ON app_private.president_map_assignments (user_id, org_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS president_map_assignments_org_idx ON app_private.president_map_assignments (org_id);
CREATE INDEX IF NOT EXISTS president_map_assignments_segment_idx ON app_private.president_map_assignments (segment_id);
CREATE INDEX IF NOT EXISTS president_map_assignments_commission_idx ON app_private.president_map_assignments (commission_id);
CREATE INDEX IF NOT EXISTS president_map_assignments_responsible_idx ON app_private.president_map_assignments (responsible_id);

-- União explícita, por UUID, das estruturas cujos módulos entram em um portal.
CREATE TABLE IF NOT EXISTS app_private.president_map_scope_entities (
  segment_id uuid NOT NULL REFERENCES public.map_segments(id) ON DELETE CASCADE,
  entity_id uuid NOT NULL REFERENCES public.map_entities(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'MODULE_PARENT' CHECK (role = 'MODULE_PARENT'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (segment_id, entity_id)
);
CREATE INDEX IF NOT EXISTS president_map_scope_entities_entity_idx ON app_private.president_map_scope_entities (entity_id);

REVOKE ALL ON app_private.president_map_assignments, app_private.president_map_scope_entities
  FROM PUBLIC, anon, authenticated;
ALTER TABLE app_private.president_map_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_private.president_map_scope_entities ENABLE ROW LEVEL SECURITY;

-- Escopos válidos de uma conta: o vínculo explícito e, a cada chamada, a pessoa,
-- a principalidade única, a conta ativa, a membresia, o segmento e o projeto.
CREATE OR REPLACE FUNCTION app_private.president_map_valid_scopes(p_user_id uuid, p_org_id uuid)
RETURNS TABLE (assignment_id uuid, project_id uuid, segment_id uuid, commission_id uuid, slug text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT a.id, a.project_id, a.segment_id, a.commission_id, s.slug
  FROM app_private.president_map_assignments a
  JOIN public.map_projects p ON p.id = a.project_id AND p.org_id = a.org_id AND p.is_archived IS NOT TRUE
  JOIN public.map_segments s ON s.id = a.segment_id AND s.project_id = a.project_id AND s.is_active IS TRUE
  JOIN public.commissions c ON c.id = a.commission_id AND c.org_id = a.org_id
    AND c.is_active IS TRUE AND c.is_official IS TRUE AND c.is_legacy IS NOT TRUE
  JOIN public.commission_responsibles r ON r.id = a.responsible_id AND r.commission_id = a.commission_id
    AND r.org_id = a.org_id AND r.user_id = a.user_id AND r.active IS TRUE AND r.is_primary IS TRUE
    AND r.responsible_type = 'pessoa' AND r.relationship_role = 'principal'
  JOIN public.commission_people cp ON cp.id = r.person_id AND cp.org_id = a.org_id AND cp.user_id = a.user_id
  JOIN auth.users u ON u.id = a.user_id AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
  WHERE p_user_id IS NOT NULL AND p_org_id IS NOT NULL
    AND a.user_id = p_user_id AND a.org_id = p_org_id
    AND a.revoked_at IS NULL AND a.edition = 2028
    AND s.slug IN ('industria-comercio-servicos', 'exporural', 'espaco-automovel', 'gastronomia')
    AND EXISTS (SELECT 1 FROM public.org_members m
                WHERE m.user_id = a.user_id AND m.org_id = a.org_id AND m.is_active IS TRUE)
    AND (SELECT count(*) FROM public.commission_responsibles x
         WHERE x.commission_id = a.commission_id AND x.active IS TRUE AND x.is_primary IS TRUE) = 1;
$fn$;

CREATE OR REPLACE FUNCTION app_private.president_map_authorize(p_org_id uuid, p_project_id uuid, p_slug text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_segment uuid;
BEGIN
  SELECT s.segment_id INTO v_segment
  FROM app_private.president_map_valid_scopes((SELECT auth.uid()), p_org_id) s
  WHERE s.project_id = p_project_id AND s.slug = p_slug;
  IF v_segment IS NULL THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN v_segment;
END $fn$;

-- Recorte único de lotes de um portal. Inventário e ficha usam só esta função.
CREATE OR REPLACE FUNCTION app_private.president_map_scope_lots(p_project_id uuid, p_segment_id uuid, p_slug text)
RETURNS TABLE (id uuid, entity_id uuid, identifier text, number text, label text, block text, status text,
  area numeric, unit text, group_id uuid, module_key text, cession_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  WITH base AS MATERIALIZED (
    SELECT l.id, l.entity_id, l.public_identifier, l.lot_number, l.display_name, l.block, l.status,
           l.official_area_sqm, coalesce(l.commercial_unit, 'SQUARE_METER') AS unit, l.cession_id,
           l.commercial_package_role, l.commercial_package_principal_lot_id,
           e.classification, e.parent_entity_id, e.metadata
    FROM public.commercial_lots l
    JOIN public.map_entities e ON e.id = l.entity_id AND e.project_id = l.project_id
    WHERE l.project_id = p_project_id AND l.archived_at IS NULL AND e.is_archived IS NOT TRUE
      AND CASE p_slug
        WHEN 'industria-comercio-servicos' THEN
          (e.segment_id = p_segment_id AND e.classification <> 'INTERNAL_STAND')
          OR (e.classification = 'INTERNAL_STAND' AND e.parent_entity_id IN (
                SELECT x.entity_id FROM app_private.president_map_scope_entities x
                WHERE x.segment_id = p_segment_id AND x.role = 'MODULE_PARENT'))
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
        WHEN p_slug <> 'gastronomia' THEN b.parent_entity_id
        WHEN b.unit = 'FIXED_PACKAGE' THEN coalesce(
          CASE WHEN b.metadata->>'commercialPackageAnchorEntityId'
                 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
               THEN (b.metadata->>'commercialPackageAnchorEntityId')::uuid END,
          b.entity_id)
        ELSE b.parent_entity_id
      END AS group_candidate
    FROM base b
    WHERE p_slug <> 'gastronomia'
      OR ((b.commercial_package_role IS DISTINCT FROM 'COMPONENT' OR b.status IN ('SOLD', 'SALE_OPEN'))
          AND NOT EXISTS (SELECT 1 FROM historic_components h WHERE h.principal_id = b.id))
  )
  SELECT k.id, k.entity_id, k.public_identifier, k.lot_number, k.display_name, k.block,
    CASE WHEN k.cession_id IS NOT NULL THEN 'CEDED' ELSE k.status END,
    CASE WHEN k.unit = 'SQUARE_METER' THEN k.official_area_sqm END,
    k.unit, g.id,
    CASE WHEN k.classification = 'INTERNAL_STAND' THEN k.metadata->>'pavilionModuleKey' END,
    k.cession_id
  FROM kept k
  LEFT JOIN public.map_entities g ON g.id = k.group_candidate AND g.project_id = p_project_id
    AND g.is_archived IS NOT TRUE;
$fn$;

-- Revogação e sucessão explícitas (uso administrativo; sem acesso por usuários).
CREATE OR REPLACE FUNCTION app_private.president_map_revoke(p_project_id uuid, p_slug text, p_reason text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_count integer;
BEGIN
  UPDATE app_private.president_map_assignments a
  SET revoked_at = now(), revoked_by = (SELECT auth.uid()), revocation_reason = p_reason
  FROM public.map_segments s
  WHERE s.id = a.segment_id AND s.slug = p_slug AND a.project_id = p_project_id AND a.revoked_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $fn$;

CREATE OR REPLACE FUNCTION app_private.president_map_assign(p_project_id uuid, p_slug text, p_responsible_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_org uuid; v_segment uuid; v_commission uuid; v_user uuid; v_id uuid;
BEGIN
  SELECT p.org_id, s.id, r.commission_id, r.user_id INTO v_org, v_segment, v_commission, v_user
  FROM public.map_projects p
  JOIN public.map_segments s ON s.project_id = p.id AND s.slug = p_slug AND s.is_active IS TRUE
  JOIN public.commission_responsibles r ON r.id = p_responsible_id AND r.org_id = p.org_id
    AND r.active IS TRUE AND r.is_primary IS TRUE AND r.user_id IS NOT NULL
  WHERE p.id = p_project_id AND p.is_archived IS NOT TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_ASSIGNMENT_INVALID' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM app_private.president_map_assignments a
             WHERE a.project_id = p_project_id AND a.segment_id = v_segment AND a.commission_id <> v_commission) THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_COMMISSION_MISMATCH' USING ERRCODE = '22023';
  END IF;
  PERFORM app_private.president_map_revoke(p_project_id, p_slug, 'succession');
  INSERT INTO app_private.president_map_assignments
    (org_id, project_id, segment_id, commission_id, responsible_id, user_id, granted_by)
  VALUES (v_org, p_project_id, v_segment, v_commission, p_responsible_id, v_user, (SELECT auth.uid()))
  RETURNING id INTO v_id;
  RETURN v_id;
END $fn$;

CREATE OR REPLACE FUNCTION public.president_map_scopes(p_org_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('project_id', s.project_id, 'commission_id', s.commission_id, 'slug', s.slug)
                     ORDER BY s.slug, s.project_id)
    FROM app_private.president_map_valid_scopes(v_user, p_org_id) s), '[]'::jsonb);
END $fn$;

CREATE OR REPLACE FUNCTION public.president_map_inventory(
  p_org_id uuid, p_project_id uuid, p_slug text, p_known_revision text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_segment uuid; v_lots jsonb; v_contexts jsonb; v_revision text; v_same boolean;
BEGIN
  v_segment := app_private.president_map_authorize(p_org_id, p_project_id, p_slug);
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
        'kind', CASE e.classification WHEN 'PAVILION' THEN 'pavilion' WHEN 'QUADRA' THEN 'block' ELSE 'structure' END,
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
  v_revision := md5(p_slug || '|' || v_lots::text || '|' || v_contexts::text);
  v_same := p_known_revision IS NOT NULL AND p_known_revision = v_revision;
  RETURN jsonb_build_object(
    'revision', v_revision,
    'lots', CASE WHEN v_same THEN NULL ELSE v_lots END,
    'contexts', CASE WHEN v_same THEN NULL ELSE v_contexts END);
END $fn$;

CREATE OR REPLACE FUNCTION public.president_map_detail(
  p_org_id uuid, p_project_id uuid, p_slug text, p_lot_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_segment uuid; v_lot record; v_renewal numeric; v_second numeric; v_original jsonb;
BEGIN
  v_segment := app_private.president_map_authorize(p_org_id, p_project_id, p_slug);
  SELECT s.* INTO v_lot
  FROM app_private.president_map_scope_lots(p_project_id, v_segment, p_slug) s
  WHERE s.id = p_lot_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF v_lot.cession_id IS NOT NULL THEN
    -- Mesma regra do painel do Mapa: valor original só para quem gerencia vendas ou contratos.
    IF public.map_has_explicit_capability(p_org_id, 'map.manage_sales')
       OR public.map_has_explicit_capability(p_org_id, 'map.manage_contracts') THEN
      SELECT l.cession_original_pricing INTO v_original FROM public.commercial_lots l WHERE l.id = p_lot_id;
      IF jsonb_typeof(v_original->'renewal') = 'number' THEN v_renewal := (v_original->>'renewal')::numeric; END IF;
      IF jsonb_typeof(v_original->'second') = 'number' THEN v_second := (v_original->>'second')::numeric; END IF;
    END IF;
  ELSE
    SELECT
      CASE WHEN count(*) FILTER (WHERE v.renovacao_total IS NULL) = 0
             AND min(v.renovacao_total) = max(v.renovacao_total) THEN max(v.renovacao_total) END,
      CASE WHEN count(*) FILTER (WHERE v.segunda_total IS NULL) = 0
             AND min(v.segunda_total) = max(v.segunda_total) THEN max(v.segunda_total) END
    INTO v_renewal, v_second
    FROM public.commercial_lot_pricing_2028 v
    WHERE v.lot_id = p_lot_id AND v.entity_id = v_lot.entity_id AND v.project_id = p_project_id
      AND v.resolution_status <> 'EXCLUIDO';
  END IF;
  RETURN jsonb_build_object('id', v_lot.id, 'number', v_lot.number, 'label', v_lot.label,
    'status', v_lot.status, 'area', v_lot.area, 'renewal', v_renewal, 'second', v_second);
END $fn$;

REVOKE ALL ON FUNCTION app_private.president_map_valid_scopes(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_private.president_map_authorize(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_private.president_map_scope_lots(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_private.president_map_revoke(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_private.president_map_assign(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.president_map_scopes(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.president_map_inventory(uuid, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.president_map_detail(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.president_map_scopes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.president_map_inventory(uuid, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.president_map_detail(uuid, uuid, text, uuid) TO authenticated;

-- Carga inicial: só quando o portal ainda não tem histórico de vínculo.
-- O responsável e a conta vêm do cadastro vigente; nenhum identificador pessoal fica neste arquivo.
DO $seed$
DECLARE
  v_org constant uuid := '985888b8-155f-4bbe-b6b9-6bef2893d99b';
  v_project constant uuid := '0538d132-34dd-4347-a33c-526edac7339c';
  v_ics constant uuid := 'a9c4e36d-acd3-4211-b56a-3e1d1359e073';
  v_pavilions constant uuid[] := ARRAY[
    '79613909-7b3b-4935-bb7b-106f32ba925f', '1023eed6-1c09-40cc-94f2-14df5452d767',
    '93e05f88-fa8e-4cc3-8294-f3f7fbd29053', 'd1ece603-4dc0-4809-8928-2265322878e1',
    'fd3ad68b-e587-4655-93e0-879e997cbea9', 'a020da30-9d3c-4d1b-8851-379f067eacdd',
    'e8e160bb-bed0-4c88-8dbd-cfb4db54c211', '9e6158b2-a96b-4919-9b47-eed33205737d']::uuid[];
  v_portal record;
  v_responsibles uuid[];
  v_users uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.map_projects p
                 WHERE p.id = v_project AND p.org_id = v_org AND p.is_archived IS NOT TRUE) THEN
    RAISE EXCEPTION 'PRESIDENT_MAP_SEED_PROJECT_MISMATCH';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM app_private.president_map_scope_entities x WHERE x.segment_id = v_ics) THEN
    IF (SELECT count(*) FROM public.map_entities e
        WHERE e.id = ANY (v_pavilions) AND e.project_id = v_project AND e.classification = 'PAVILION'
          AND e.is_archived IS NOT TRUE
          AND e.public_identifier IN ('B1', 'B6', 'B8', 'B10', 'B4', 'B3', 'B5', 'B2')) <> 8 THEN
      RAISE EXCEPTION 'PRESIDENT_MAP_SEED_PAVILION_MISMATCH';
    END IF;
    INSERT INTO app_private.president_map_scope_entities (segment_id, entity_id)
    SELECT v_ics, unnest(v_pavilions) ON CONFLICT DO NOTHING;
  END IF;

  FOR v_portal IN
    SELECT * FROM (VALUES
      ('industria-comercio-servicos', 'a9c4e36d-acd3-4211-b56a-3e1d1359e073'::uuid, '6c9d59a8-2ff9-4909-89d6-044a1fe1b393'::uuid),
      ('exporural', 'feb6fcb7-5bc4-4725-ad74-d408a7b56522'::uuid, '2fc57f56-96ce-4c49-963b-3a0a4f794908'::uuid),
      ('espaco-automovel', '690c21cb-51b0-43df-b73e-a38960521df5'::uuid, '73228ac5-a18d-404e-89a1-475ef15a8564'::uuid),
      ('gastronomia', 'd0b86263-6b6d-4cf2-8170-befa75d854cb'::uuid, 'e70ac6b3-9aa7-425e-aff9-69420d30c2df'::uuid)
    ) AS t(slug, segment_id, commission_id)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.map_segments s
                   WHERE s.id = v_portal.segment_id AND s.project_id = v_project
                     AND s.slug = v_portal.slug AND s.is_active IS TRUE) THEN
      RAISE EXCEPTION 'PRESIDENT_MAP_SEED_SEGMENT_MISMATCH %', v_portal.slug;
    END IF;
    CONTINUE WHEN EXISTS (SELECT 1 FROM app_private.president_map_assignments a
                          WHERE a.project_id = v_project AND a.segment_id = v_portal.segment_id);
    SELECT array_agg(r.id), array_agg(r.user_id) INTO v_responsibles, v_users
    FROM public.commission_responsibles r
    JOIN public.commissions c ON c.id = r.commission_id AND c.org_id = v_org
      AND c.is_active IS TRUE AND c.is_official IS TRUE AND c.is_legacy IS NOT TRUE
    JOIN public.commission_people cp ON cp.id = r.person_id AND cp.org_id = v_org AND cp.user_id = r.user_id
    JOIN auth.users u ON u.id = r.user_id AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
      AND (u.banned_until IS NULL OR u.banned_until <= now())
    WHERE r.commission_id = v_portal.commission_id AND r.org_id = v_org
      AND r.active IS TRUE AND r.is_primary IS TRUE
      AND r.responsible_type = 'pessoa' AND r.relationship_role = 'principal'
      AND EXISTS (SELECT 1 FROM public.org_members m
                  WHERE m.user_id = r.user_id AND m.org_id = v_org AND m.is_active IS TRUE);
    IF coalesce(array_length(v_responsibles, 1), 0) <> 1
       OR (SELECT count(*) FROM public.commission_responsibles x
           WHERE x.commission_id = v_portal.commission_id AND x.active IS TRUE AND x.is_primary IS TRUE) <> 1 THEN
      RAISE EXCEPTION 'PRESIDENT_MAP_SEED_PRINCIPAL_NOT_UNIQUE %', v_portal.slug;
    END IF;
    INSERT INTO app_private.president_map_assignments
      (org_id, project_id, segment_id, commission_id, responsible_id, user_id)
    VALUES (v_org, v_project, v_portal.segment_id, v_portal.commission_id, v_responsibles[1], v_users[1]);
  END LOOP;
END $seed$;
-- <<< canonical-end 20261204050000
DO $register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261204050000' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261204050000';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));
  IF length(v_canonical) < 10000 OR strpos(v_canonical, 'president_map_detail') = 0 THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_INCOMPLETE';
  END IF;
  IF to_regprocedure('public.president_map_scopes(uuid)') IS NULL
     OR to_regprocedure('public.president_map_inventory(uuid,uuid,text,text)') IS NULL
     OR to_regprocedure('public.president_map_detail(uuid,uuid,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED functions';
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261204050000', 'president_map_portal', ARRAY[v_canonical]
  WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261204050000');
END $register$;