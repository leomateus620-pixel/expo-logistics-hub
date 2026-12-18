-- Fenasoja 2028 · Origem dos expositores
-- Fonte de verdade comercial: lot_sale_orders + lot_sale_order_items (SIGNED) + lot_sales (CONFIRMED)
-- Exclui itens cancelados/pendentes, pedidos revertidos, lotes arquivados e cessões não comerciais.
-- Separa atualização das vendas (tempo real por consulta) da base cadastral versionada da Receita Federal (lotes atômicos).

BEGIN;

-- ── 1. Normalização e validação completa de CNPJ (preservando zeros à esquerda) ──

CREATE OR REPLACE FUNCTION public.normalize_validate_cnpj(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
STRICT
SET search_path = public, pg_temp
AS $$
DECLARE
  v_digits text;
  v_w1 integer[] := ARRAY[5,4,3,2,9,8,7,6,5,4,3,2];
  v_w2 integer[] := ARRAY[6,5,4,3,2,9,8,7,6,5,4,3,2];
  v_sum integer := 0;
  v_rem integer;
  v_d1 integer;
  v_d2 integer;
  v_i integer;
BEGIN
  v_digits := regexp_replace(p_raw, '\D', '', 'g');
  IF length(v_digits) <> 14 THEN
    RETURN NULL;
  END IF;
  -- Rejeita sequências repetidas inválidas (00000000000000 .. 99999999999999)
  IF v_digits ~ '^(\d)\1{13}$' THEN
    RETURN NULL;
  END IF;

  v_sum := 0;
  FOR v_i IN 1..12 LOOP
    v_sum := v_sum + substr(v_digits, v_i, 1)::integer * v_w1[v_i];
  END LOOP;
  v_rem := v_sum % 11;
  v_d1 := CASE WHEN v_rem < 2 THEN 0 ELSE 11 - v_rem END;
  IF substr(v_digits, 13, 1)::integer <> v_d1 THEN
    RETURN NULL;
  END IF;

  v_sum := 0;
  FOR v_i IN 1..13 LOOP
    v_sum := v_sum + substr(v_digits, v_i, 1)::integer * v_w2[v_i];
  END LOOP;
  v_rem := v_sum % 11;
  v_d2 := CASE WHEN v_rem < 2 THEN 0 ELSE 11 - v_rem END;
  IF substr(v_digits, 14, 1)::integer <> v_d2 THEN
    RETURN NULL;
  END IF;

  RETURN v_digits;
END;
$$;

CREATE OR REPLACE FUNCTION public.format_cnpj_br(p_cnpj14 text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_cnpj14 ~ '^[0-9]{14}$' THEN
      substr(p_cnpj14, 1, 2) || '.' || substr(p_cnpj14, 3, 3) || '.' || substr(p_cnpj14, 6, 3)
      || '/' || substr(p_cnpj14, 9, 4) || '-' || substr(p_cnpj14, 13, 2)
    ELSE NULL
  END;
$$;

-- Distância geodésica (Haversine, raio médio WGS84 = 6371.0088 km) entre duas coordenadas.
CREATE OR REPLACE FUNCTION public.haversine_km(
  p_lat1 double precision,
  p_lng1 double precision,
  p_lat2 double precision,
  p_lng2 double precision
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public, pg_temp
AS $$
  SELECT round((
    6371.0088 * 2.0 * asin(least(1.0, sqrt(
      power(sin(radians((p_lat2 - p_lat1) / 2.0)), 2) +
      cos(radians(p_lat1)) * cos(radians(p_lat2)) *
      power(sin(radians((p_lng2 - p_lng1) / 2.0)), 2)
    )))
  )::numeric, 1);
$$;

REVOKE ALL ON FUNCTION public.normalize_validate_cnpj(text), public.format_cnpj_br(text), public.haversine_km(double precision, double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.normalize_validate_cnpj(text), public.format_cnpj_br(text), public.haversine_km(double precision, double precision, double precision, double precision) TO authenticated, service_role;

-- ── 2. Referências geográficas IBGE, equivalência validada RFB ↔ IBGE e lotes CNPJ ──

CREATE TABLE IF NOT EXISTS public.geo_municipalities (
  ibge_code char(7) PRIMARY KEY CHECK (ibge_code ~ '^[0-9]{7}$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  uf char(2) NOT NULL CHECK (uf ~ '^[A-Z]{2}$'),
  seat_lat double precision NOT NULL CHECK (seat_lat BETWEEN -35.0 AND 6.0),
  seat_lng double precision NOT NULL CHECK (seat_lng BETWEEN -75.0 AND -32.0),
  ibge_source_version text NOT NULL DEFAULT 'IBGE Localidades 2024',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geo_municipalities_uf_idx ON public.geo_municipalities (uf, name);

-- Equivalência canônica explícita: código municipal da Receita Federal (TOM 4 dígitos) → código IBGE (7 dígitos).
-- Os dois códigos nunca são tratados como intercambiáveis.
CREATE TABLE IF NOT EXISTS public.geo_rfb_ibge_municipality_map (
  rfb_code char(4) PRIMARY KEY CHECK (rfb_code ~ '^[0-9]{4}$'),
  ibge_code char(7) NOT NULL REFERENCES public.geo_municipalities(ibge_code) ON DELETE RESTRICT,
  uf char(2) NOT NULL CHECK (uf ~ '^[A-Z]{2}$'),
  rfb_name text NOT NULL,
  validated_source text NOT NULL DEFAULT 'RFB TOM / IBGE equivalência oficial',
  validated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geo_rfb_ibge_map_ibge_idx ON public.geo_rfb_ibge_municipality_map (ibge_code);

-- Lotes versionados dos Dados Abertos do CNPJ (Receita Federal) — promoção atômica e idempotente.
CREATE TABLE IF NOT EXISTS public.cnpj_registry_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competencia text NOT NULL CHECK (competencia ~ '^[0-9]{4}-[0-9]{2}$'),
  source_name text NOT NULL DEFAULT 'Receita Federal · Dados Abertos do CNPJ',
  source_url text NOT NULL DEFAULT 'https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj',
  batch_key text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'STAGING' CHECK (status IN ('STAGING', 'VALIDATED', 'ACTIVE', 'FAILED', 'SUPERSEDED')),
  record_count integer NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  validation_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now(),
  promoted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cnpj_registry_batches_single_active_uidx
  ON public.cnpj_registry_batches (status) WHERE status = 'ACTIVE';

-- Origem cadastral por estabelecimento CNPJ (14 dígitos), versionada por lote.
-- Armazena exclusivamente vínculo municipal/UF e nomes comerciais públicos — sem logradouro, telefone, e-mail, sócios ou CPF.
CREATE TABLE IF NOT EXISTS public.cnpj_establishment_origins (
  batch_id uuid NOT NULL REFERENCES public.cnpj_registry_batches(id) ON DELETE CASCADE,
  cnpj char(14) NOT NULL CHECK (cnpj ~ '^[0-9]{14}$'),
  razao_social text,
  nome_fantasia text,
  rfb_municipality_code char(4),
  ibge_code char(7) REFERENCES public.geo_municipalities(ibge_code) ON DELETE RESTRICT,
  uf char(2) CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$'),
  cadastral_status text,
  resolution_status text NOT NULL DEFAULT 'CONFIRMED'
    CHECK (resolution_status IN ('CONFIRMED', 'PENDING_CONFIRMATION', 'RFB_MAPPING_DIVERGENCE', 'MISSING_ADDRESS')),
  divergence_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (batch_id, cnpj),
  CONSTRAINT cnpj_establishment_origins_confirmed_ibge_chk CHECK (
    resolution_status <> 'CONFIRMED' OR (ibge_code IS NOT NULL AND uf IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS cnpj_establishment_origins_batch_ibge_idx
  ON public.cnpj_establishment_origins (batch_id, ibge_code) WHERE resolution_status = 'CONFIRMED';

-- Rotas rodoviárias pré-calculadas no servidor (uma rota por município → acesso oficial do Parque em Santa Rosa).
CREATE TABLE IF NOT EXISTS public.origin_road_routes (
  origin_ibge_code char(7) NOT NULL REFERENCES public.geo_municipalities(ibge_code) ON DELETE CASCADE,
  destination_key text NOT NULL DEFAULT 'PARQUE_FENASOJA_SANTA_ROSA',
  profile text NOT NULL DEFAULT 'driving' CHECK (profile IN ('driving')),
  provider text NOT NULL,
  dataset_version text NOT NULL,
  distance_meters integer NOT NULL CHECK (distance_meters >= 0),
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  geometry_geojson jsonb NOT NULL,
  attribution text NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (origin_ibge_code, destination_key, profile)
);

-- Segurança rigorosa: tabelas brutas não são acessíveis diretamente pelo cliente.
ALTER TABLE public.geo_municipalities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_rfb_ibge_municipality_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cnpj_registry_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cnpj_establishment_origins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.origin_road_routes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.geo_municipalities, public.geo_rfb_ibge_municipality_map,
  public.cnpj_registry_batches, public.cnpj_establishment_origins, public.origin_road_routes
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.geo_municipalities, public.geo_rfb_ibge_municipality_map,
  public.cnpj_registry_batches, public.cnpj_establishment_origins, public.origin_road_routes
  TO service_role;

-- ── 3. Sementes verificadas das sedes municipais do IBGE (sede + polos regionais e capitais) ──

INSERT INTO public.geo_municipalities (ibge_code, name, uf, seat_lat, seat_lng, ibge_source_version) VALUES
  ('4317202', 'Santa Rosa', 'RS', -27.8708, -54.4814, 'IBGE Localidades 2024'),
  ('4317905', 'Santo Cristo', 'RS', -27.8239, -54.6631, 'IBGE Localidades 2024'),
  ('4321808', 'Três de Maio', 'RS', -27.7733, -54.2400, 'IBGE Localidades 2024'),
  ('4317509', 'Santo Ângelo', 'RS', -28.2989, -54.2631, 'IBGE Localidades 2024'),
  ('4309605', 'Horizontina', 'RS', -27.6261, -54.3078, 'IBGE Localidades 2024'),
  ('4322301', 'Tuparendi', 'RS', -27.7561, -54.4817, 'IBGE Localidades 2024'),
  ('4309001', 'Giruá', 'RS', -28.0308, -54.3489, 'IBGE Localidades 2024'),
  ('4310207', 'Ijuí', 'RS', -28.3878, -53.9147, 'IBGE Localidades 2024'),
  ('4314100', 'Passo Fundo', 'RS', -28.2628, -52.4067, 'IBGE Localidades 2024'),
  ('4314902', 'Porto Alegre', 'RS', -30.0346, -51.2177, 'IBGE Localidades 2024'),
  ('4305108', 'Caxias do Sul', 'RS', -29.1678, -51.1794, 'IBGE Localidades 2024'),
  ('4316907', 'Santa Maria', 'RS', -29.6842, -53.8069, 'IBGE Localidades 2024'),
  ('4304606', 'Canoas', 'RS', -29.9178, -51.1836, 'IBGE Localidades 2024'),
  ('4313409', 'Novo Hamburgo', 'RS', -29.6783, -51.1306, 'IBGE Localidades 2024'),
  ('4318705', 'São Leopoldo', 'RS', -29.7603, -51.1472, 'IBGE Localidades 2024'),
  ('4302105', 'Bento Gonçalves', 'RS', -29.1714, -51.5192, 'IBGE Localidades 2024'),
  ('4307005', 'Erechim', 'RS', -27.6342, -52.2739, 'IBGE Localidades 2024'),
  ('4306106', 'Cruz Alta', 'RS', -28.6386, -53.6064, 'IBGE Localidades 2024'),
  ('4308508', 'Frederico Westphalen', 'RS', -27.3592, -53.3944, 'IBGE Localidades 2024'),
  ('4313904', 'Panambi', 'RS', -28.2925, -53.5017, 'IBGE Localidades 2024'),
  ('4304705', 'Carazinho', 'RS', -28.2839, -52.7864, 'IBGE Localidades 2024'),
  ('4311403', 'Lajeado', 'RS', -29.4669, -51.9614, 'IBGE Localidades 2024'),
  ('4316808', 'Santa Cruz do Sul', 'RS', -29.7175, -52.4258, 'IBGE Localidades 2024'),
  ('4314407', 'Pelotas', 'RS', -31.7654, -52.3376, 'IBGE Localidades 2024'),
  ('4303103', 'Cachoeirinha', 'RS', -29.9511, -51.0939, 'IBGE Localidades 2024'),
  ('4309209', 'Gravataí', 'RS', -29.9442, -50.9919, 'IBGE Localidades 2024'),
  ('4311809', 'Marau', 'RS', -28.4492, -52.2000, 'IBGE Localidades 2024'),
  ('4318903', 'São Luiz Gonzaga', 'RS', -28.4083, -54.9608, 'IBGE Localidades 2024'),
  ('4305207', 'Cerro Largo', 'RS', -28.1486, -54.7381, 'IBGE Localidades 2024'),
  ('4309506', 'Guarani das Missões', 'RS', -28.1408, -54.5581, 'IBGE Localidades 2024'),
  ('4322103', 'Tucunduva', 'RS', -27.6569, -54.4403, 'IBGE Localidades 2024'),
  ('4303707', 'Campina das Missões', 'RS', -27.9889, -54.8403, 'IBGE Localidades 2024'),
  ('4304309', 'Cândido Godói', 'RS', -27.9519, -54.7519, 'IBGE Localidades 2024'),
  ('4302204', 'Boa Vista do Buricá', 'RS', -27.6689, -54.1108, 'IBGE Localidades 2024'),
  ('4306007', 'Crissiumal', 'RS', -27.4997, -54.1011, 'IBGE Localidades 2024'),
  ('4321907', 'Três Passos', 'RS', -27.4556, -53.9319, 'IBGE Localidades 2024'),
  ('4310405', 'Independência', 'RS', -27.8331, -54.1886, 'IBGE Localidades 2024'),
  ('4315008', 'Porto Lucena', 'RS', -27.8561, -55.0164, 'IBGE Localidades 2024'),
  ('4315057', 'Porto Mauá', 'RS', -27.5750, -54.6681, 'IBGE Localidades 2024'),
  ('4300307', 'Alecrim', 'RS', -27.6553, -54.7647, 'IBGE Localidades 2024'),
  ('4300406', 'Alegria', 'RS', -27.8342, -54.0581, 'IBGE Localidades 2024'),
  ('4204202', 'Chapecó', 'SC', -27.1006, -52.6152, 'IBGE Localidades 2024'),
  ('4205407', 'Florianópolis', 'SC', -27.5954, -48.5480, 'IBGE Localidades 2024'),
  ('4209102', 'Joinville', 'SC', -26.3045, -48.8487, 'IBGE Localidades 2024'),
  ('4202404', 'Blumenau', 'SC', -26.9194, -49.0661, 'IBGE Localidades 2024'),
  ('4208203', 'Itajaí', 'SC', -26.9078, -48.6619, 'IBGE Localidades 2024'),
  ('4217204', 'São Miguel do Oeste', 'SC', -26.7250, -53.5181, 'IBGE Localidades 2024'),
  ('4204301', 'Concórdia', 'SC', -27.2342, -52.0278, 'IBGE Localidades 2024'),
  ('4219507', 'Xanxerê', 'SC', -26.8769, -52.4042, 'IBGE Localidades 2024'),
  ('4212908', 'Pinhalzinho', 'SC', -26.8481, -52.9922, 'IBGE Localidades 2024'),
  ('4210506', 'Maravilha', 'SC', -26.7658, -53.1753, 'IBGE Localidades 2024'),
  ('4106902', 'Curitiba', 'PR', -25.4284, -49.2733, 'IBGE Localidades 2024'),
  ('4113700', 'Londrina', 'PR', -23.3045, -51.1696, 'IBGE Localidades 2024'),
  ('4115200', 'Maringá', 'PR', -23.4205, -51.9333, 'IBGE Localidades 2024'),
  ('4104808', 'Cascavel', 'PR', -24.9555, -53.4552, 'IBGE Localidades 2024'),
  ('4118501', 'Pato Branco', 'PR', -26.2295, -52.6716, 'IBGE Localidades 2024'),
  ('4108403', 'Francisco Beltrão', 'PR', -26.0811, -53.0550, 'IBGE Localidades 2024'),
  ('4127700', 'Toledo', 'PR', -24.7136, -53.7431, 'IBGE Localidades 2024'),
  ('4119905', 'Ponta Grossa', 'PR', -25.0916, -50.1668, 'IBGE Localidades 2024'),
  ('4108304', 'Foz do Iguaçu', 'PR', -25.5469, -54.5882, 'IBGE Localidades 2024'),
  ('3550308', 'São Paulo', 'SP', -23.5505, -46.6333, 'IBGE Localidades 2024'),
  ('3509502', 'Campinas', 'SP', -22.9099, -47.0626, 'IBGE Localidades 2024'),
  ('3543402', 'Ribeirão Preto', 'SP', -21.1775, -47.8103, 'IBGE Localidades 2024'),
  ('3552205', 'Sorocaba', 'SP', -23.5015, -47.4526, 'IBGE Localidades 2024'),
  ('3525904', 'Jundiaí', 'SP', -23.1857, -46.8978, 'IBGE Localidades 2024'),
  ('3505708', 'Barueri', 'SP', -23.5112, -46.8761, 'IBGE Localidades 2024')
ON CONFLICT (ibge_code) DO NOTHING;

-- ── 4. Promoção atômica e validação de lote de endereços CNPJ (service_role / processo interno) ──

CREATE OR REPLACE FUNCTION app_private.promote_cnpj_origin_batch(p_batch_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_batch public.cnpj_registry_batches%ROWTYPE;
  v_total integer;
  v_confirmed integer;
  v_pending integer;
  v_invalid_cnpj integer;
  v_uf_mismatch integer;
  v_report jsonb;
BEGIN
  SELECT * INTO v_batch FROM public.cnpj_registry_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BATCH_NOT_FOUND'; END IF;
  IF v_batch.status = 'ACTIVE' THEN
    RETURN jsonb_build_object('batchId', p_batch_id, 'status', 'ACTIVE', 'idempotent', true);
  END IF;

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE resolution_status = 'CONFIRMED')::int,
    count(*) FILTER (WHERE resolution_status <> 'CONFIRMED')::int,
    count(*) FILTER (WHERE public.normalize_validate_cnpj(cnpj) IS NULL)::int,
    count(*) FILTER (
      WHERE resolution_status = 'CONFIRMED'
        AND EXISTS (SELECT 1 FROM public.geo_municipalities m WHERE m.ibge_code = o.ibge_code AND m.uf IS DISTINCT FROM o.uf)
    )::int
  INTO v_total, v_confirmed, v_pending, v_invalid_cnpj, v_uf_mismatch
  FROM public.cnpj_establishment_origins o
  WHERE o.batch_id = p_batch_id;

  v_report := jsonb_build_object(
    'totalRecords', v_total,
    'confirmedRecords', v_confirmed,
    'pendingOrDivergentRecords', v_pending,
    'invalidCnpjRecords', v_invalid_cnpj,
    'ufMismatchRecords', v_uf_mismatch,
    'validatedAt', now()
  );

  IF v_total = 0 OR v_invalid_cnpj > 0 OR v_uf_mismatch > 0 THEN
    UPDATE public.cnpj_registry_batches
       SET status = 'FAILED', record_count = v_total, validation_report = v_report
     WHERE id = p_batch_id;
    RAISE EXCEPTION 'CNPJ_BATCH_VALIDATION_FAILED:%', v_report::text;
  END IF;

  -- Preserva último retrato válido até que todas as validações acima passem.
  UPDATE public.cnpj_registry_batches
     SET status = 'SUPERSEDED'
   WHERE status = 'ACTIVE' AND id <> p_batch_id;

  UPDATE public.cnpj_registry_batches
     SET status = 'ACTIVE',
         record_count = v_total,
         validation_report = v_report,
         promoted_at = now()
   WHERE id = p_batch_id;

  RETURN jsonb_build_object('batchId', p_batch_id, 'status', 'ACTIVE', 'report', v_report);
END;
$$;
REVOKE ALL ON FUNCTION app_private.promote_cnpj_origin_batch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.promote_cnpj_origin_batch(uuid) TO service_role;

-- ── 5. Auxiliares internos de autorização comercial e fonte de verdade das vendas ──

CREATE OR REPLACE FUNCTION app_private.commercial_origins_access(p_project_id uuid)
RETURNS TABLE(org_id uuid, can_view_summary boolean, can_view_details boolean, can_open_sales boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid;
  v_analytics boolean;
  v_sales boolean;
  v_contracts boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  SELECT mp.org_id INTO v_org
    FROM public.map_projects mp
   WHERE mp.id = p_project_id AND mp.is_archived = false;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'PROJECT_NOT_FOUND';
  END IF;

  v_analytics := coalesce(public.map_has_explicit_capability(v_org, 'map.analytics.view'), false);
  v_sales := coalesce(public.map_has_explicit_capability(v_org, 'map.manage_sales'), false);
  v_contracts := coalesce(public.map_has_explicit_capability(v_org, 'map.manage_contracts'), false);

  -- Leitura apenas de mapa comercial (map.view) NÃO autoriza acesso a esta tela nem aos detalhes.
  IF NOT (v_analytics OR v_sales OR v_contracts) THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
  END IF;

  RETURN QUERY SELECT v_org, true, (v_sales OR v_contracts), v_sales;
END;
$$;
REVOKE ALL ON FUNCTION app_private.commercial_origins_access(uuid) FROM PUBLIC, anon, authenticated;

-- ── 6. RPC de resolução leve de projeto ativo (sem inicializar o mapa 3D) ──

CREATE OR REPLACE FUNCTION public.resolve_commercial_origins_project(p_org_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_project record;
  v_access record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT mp.id, mp.org_id, mp.name
    INTO v_project
    FROM public.map_projects mp
   WHERE mp.is_archived = false
     AND (p_org_id IS NULL OR mp.org_id = p_org_id)
     AND (
       public.map_has_explicit_capability(mp.org_id, 'map.manage_sales')
       OR public.map_has_explicit_capability(mp.org_id, 'map.analytics.view')
       OR public.map_has_explicit_capability(mp.org_id, 'map.manage_contracts')
     )
   ORDER BY mp.updated_at DESC
   LIMIT 1;

  IF v_project.id IS NULL THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
  END IF;

  SELECT * INTO v_access FROM app_private.commercial_origins_access(v_project.id);

  RETURN jsonb_build_object(
    'projectId', v_project.id,
    'orgId', v_project.org_id,
    'projectName', v_project.name,
    'capabilities', jsonb_build_object(
      'canViewSummary', v_access.can_view_summary,
      'canViewDetails', v_access.can_view_details,
      'canOpenSaleLinks', v_access.can_open_sales
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_commercial_origins_project(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_commercial_origins_project(uuid) TO authenticated;

-- ── 7. RPC 1: Agregação por município (SEM CNPJs e SEM nomes de compradores) ──

CREATE OR REPLACE FUNCTION public.get_commercial_exhibitor_origins_summary(p_project_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_access record;
  v_batch public.cnpj_registry_batches%ROWTYPE;
  v_park_lat constant double precision := -27.84502;
  v_park_lng constant double precision := -54.47892;
  v_hq_ibge constant char(7) := '4317202';
  v_municipalities jsonb;
  v_reconciliation jsonb;
  v_road_coverage jsonb;
  v_sales_updated_at timestamptz;
BEGIN
  SELECT * INTO v_access FROM app_private.commercial_origins_access(p_project_id);

  SELECT * INTO v_batch
    FROM public.cnpj_registry_batches
   WHERE status = 'ACTIVE'
   ORDER BY promoted_at DESC NULLS LAST, processed_at DESC
   LIMIT 1;

  SELECT max(greatest(o.updated_at, coalesce(i.signed_at, o.updated_at)))
    INTO v_sales_updated_at
    FROM public.lot_sale_orders o
    LEFT JOIN public.lot_sale_order_items i ON i.order_id = o.id
   WHERE o.project_id = p_project_id;

  WITH order_rollup AS (
    SELECT
      o.id AS order_id,
      o.status AS order_status,
      o.reverted_at,
      o.document_number AS order_doc,
      o.exhibitor_id,
      count(i.id) FILTER (WHERE i.contract_state = 'SIGNED' AND i.cancelled_at IS NULL)::int AS signed_items,
      count(i.id) FILTER (WHERE i.contract_state = 'PENDING_SIGNATURE' AND i.cancelled_at IS NULL)::int AS pending_items,
      count(i.id) FILTER (WHERE i.contract_state = 'LEGACY_UNVERIFIED' AND i.cancelled_at IS NULL)::int AS legacy_items
    FROM public.lot_sale_orders o
    JOIN public.lot_sale_order_items i ON i.order_id = o.id
    WHERE o.project_id = p_project_id
      AND (o.reverted_at IS NULL OR EXISTS (
        SELECT 1 FROM public.lot_sale_order_items fi WHERE fi.order_id = o.id AND fi.commercial_unit = 'FOOD_POINT'
      ))
    GROUP BY o.id
  ),
  standalone_legacy AS (
    SELECT s.id
    FROM public.lot_sales s
    JOIN public.commercial_lots l ON l.id = s.lot_id
    WHERE l.project_id = p_project_id
      AND s.reverted_at IS NULL
      AND s.status <> 'REVERTED'
      AND NOT EXISTS (SELECT 1 FROM public.lot_sale_order_items oi WHERE oi.sale_id = s.id)
  ),
  -- Itens efetivamente concluídos: SIGNED + venda CONFIRMED + pedido ativo (sem revertidos/cancelados/cessões).
  -- Pedidos com estados mistos contribuem apenas com seus itens SIGNED/CONFIRMED.
  confirmed_items AS (
    SELECT
      o.id AS order_id,
      i.id AS item_id,
      i.lot_id,
      coalesce(nullif(btrim(o.document_number), ''), nullif(btrim(s.document_number), '')) AS contracted_doc_raw,
      regexp_replace(coalesce(nullif(btrim(o.document_number), ''), nullif(btrim(s.document_number), ''), ''), '\D', '', 'g') AS contracted_doc_digits,
      public.normalize_validate_cnpj(coalesce(nullif(btrim(o.document_number), ''), nullif(btrim(s.document_number), ''))) AS contracted_cnpj,
      ex.document_normalized AS current_exhibitor_doc
    FROM public.lot_sale_orders o
    JOIN public.lot_sale_order_items i ON i.order_id = o.id
    JOIN public.lot_sales s ON s.id = i.sale_id
    JOIN public.commercial_lots l ON l.id = i.lot_id
    LEFT JOIN public.commercial_exhibitors ex ON ex.id = o.exhibitor_id
    WHERE o.project_id = p_project_id
      AND o.status = 'CONFIRMED'
      AND o.reverted_at IS NULL
      AND i.contract_state = 'SIGNED'
      AND i.cancelled_at IS NULL
      AND s.status = 'CONFIRMED'
      AND s.reverted_at IS NULL
      AND l.project_id = p_project_id
      AND l.archived_at IS NULL
      AND l.cession_id IS NULL
  ),
  cnpj_items AS (
    SELECT
      ci.*,
      eo.ibge_code,
      eo.resolution_status
    FROM confirmed_items ci
    LEFT JOIN public.cnpj_establishment_origins eo
      ON eo.batch_id = v_batch.id AND eo.cnpj = ci.contracted_cnpj
    WHERE ci.contracted_cnpj IS NOT NULL
  ),
  located_by_municipality AS (
    SELECT
      m.ibge_code,
      m.name,
      m.uf,
      m.seat_lat AS lat,
      m.seat_lng AS lng,
      (m.ibge_code = v_hq_ibge) AS is_headquarters,
      count(DISTINCT ci.contracted_cnpj)::int AS cnpj_count,
      count(DISTINCT ci.order_id)::int AS order_count,
      count(DISTINCT ci.lot_id)::int AS lot_count,
      CASE
        WHEN m.ibge_code = v_hq_ibge THEN 0::numeric
        ELSE public.haversine_km(m.seat_lat, m.seat_lng, v_park_lat, v_park_lng)
      END AS geodesic_distance_km,
      CASE
        WHEN m.ibge_code = v_hq_ibge THEN 0::numeric
        WHEN rr.distance_meters IS NOT NULL THEN round((rr.distance_meters / 1000.0)::numeric, 1)
        ELSE NULL
      END AS road_distance_km,
      rr.duration_seconds AS road_duration_seconds,
      (rr.origin_ibge_code IS NOT NULL) AS has_road_route
    FROM cnpj_items ci
    JOIN public.geo_municipalities m ON m.ibge_code = ci.ibge_code
    LEFT JOIN public.origin_road_routes rr
      ON rr.origin_ibge_code = m.ibge_code
     AND rr.destination_key = 'PARQUE_FENASOJA_SANTA_ROSA'
     AND rr.profile = 'driving'
    WHERE ci.resolution_status = 'CONFIRMED'
    GROUP BY m.ibge_code, m.name, m.uf, m.seat_lat, m.seat_lng, rr.distance_meters, rr.duration_seconds, rr.origin_ibge_code
  )
  SELECT
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'ibgeCode', trim(lm.ibge_code),
        'name', lm.name,
        'uf', trim(lm.uf),
        'lat', lm.lat,
        'lng', lm.lng,
        'isHeadquarters', lm.is_headquarters,
        'cnpjCount', lm.cnpj_count,
        'orderCount', lm.order_count,
        'lotCount', lm.lot_count,
        'geodesicDistanceKm', lm.geodesic_distance_km,
        'roadDistanceKm', lm.road_distance_km,
        'roadDurationSeconds', lm.road_duration_seconds,
        'hasRoadRoute', lm.has_road_route
      ) ORDER BY lm.cnpj_count DESC, lm.lot_count DESC, lm.name ASC)
      FROM located_by_municipality lm
    ), '[]'::jsonb),
    jsonb_build_object(
      'activeRecords', (SELECT count(*)::int FROM order_rollup) + (SELECT count(*)::int FROM standalone_legacy),
      'pendingSignatureRecords', (SELECT count(*)::int FROM order_rollup WHERE pending_items > 0),
      'confirmedSignatureRecords', (SELECT count(*)::int FROM order_rollup WHERE signed_items > 0 AND pending_items = 0),
      'partialSignatureRecords', (SELECT count(*)::int FROM order_rollup WHERE signed_items > 0 AND pending_items > 0),
      'legacyUnverifiedRecords', (SELECT count(*)::int FROM order_rollup WHERE legacy_items > 0) + (SELECT count(*)::int FROM standalone_legacy),
      'confirmedCnpjOrders', (SELECT count(DISTINCT order_id)::int FROM confirmed_items WHERE contracted_cnpj IS NOT NULL),
      'confirmedCpfOrders', (SELECT count(DISTINCT order_id)::int FROM confirmed_items WHERE contracted_cnpj IS NULL AND length(contracted_doc_digits) = 11),
      'confirmedInvalidDocOrders', (SELECT count(DISTINCT order_id)::int FROM confirmed_items WHERE contracted_cnpj IS NULL AND length(contracted_doc_digits) <> 11),
      'confirmedDistinctCnpjs', (SELECT count(DISTINCT contracted_cnpj)::int FROM cnpj_items),
      'locatedDistinctCnpjs', (SELECT count(DISTINCT contracted_cnpj)::int FROM cnpj_items WHERE resolution_status = 'CONFIRMED' AND ibge_code IS NOT NULL),
      'unconfirmedMunicipalityCnpjs', (SELECT count(DISTINCT contracted_cnpj)::int FROM cnpj_items WHERE resolution_status IS DISTINCT FROM 'CONFIRMED' OR ibge_code IS NULL),
      'divergentExhibitorDocOrders', (
        SELECT count(DISTINCT order_id)::int
        FROM cnpj_items
        WHERE current_exhibitor_doc IS NOT NULL
          AND current_exhibitor_doc IS DISTINCT FROM contracted_cnpj
      ),
      'confirmedCnpjLots', (SELECT count(DISTINCT lot_id)::int FROM cnpj_items),
      'excludedCessionLots', (
        SELECT count(*)::int
        FROM public.commercial_lots
        WHERE project_id = p_project_id AND archived_at IS NULL AND cession_id IS NOT NULL
      )
    ),
    jsonb_build_object(
      'totalExternalMunicipalities', (SELECT count(*)::int FROM located_by_municipality WHERE NOT is_headquarters),
      'coveredExternalMunicipalities', (SELECT count(*)::int FROM located_by_municipality WHERE NOT is_headquarters AND has_road_route),
      'provider', (
        SELECT rr.provider
        FROM public.origin_road_routes rr
        WHERE rr.destination_key = 'PARQUE_FENASOJA_SANTA_ROSA' AND rr.profile = 'driving'
        ORDER BY rr.computed_at DESC
        LIMIT 1
      ),
      'datasetVersion', (
        SELECT rr.dataset_version
        FROM public.origin_road_routes rr
        WHERE rr.destination_key = 'PARQUE_FENASOJA_SANTA_ROSA' AND rr.profile = 'driving'
        ORDER BY rr.computed_at DESC
        LIMIT 1
      ),
      'attribution', (
        SELECT rr.attribution
        FROM public.origin_road_routes rr
        WHERE rr.destination_key = 'PARQUE_FENASOJA_SANTA_ROSA' AND rr.profile = 'driving'
        ORDER BY rr.computed_at DESC
        LIMIT 1
      )
    )
  INTO v_municipalities, v_reconciliation, v_road_coverage;

  RETURN jsonb_build_object(
    'projectId', p_project_id,
    'headquarters', jsonb_build_object(
      'ibgeCode', trim(v_hq_ibge),
      'name', 'Santa Rosa',
      'uf', 'RS',
      'parkName', 'Parque de Exposições Alfredo Leandro Carlson',
      'parkLat', v_park_lat,
      'parkLng', v_park_lng
    ),
    'municipalities', v_municipalities,
    'reconciliation', v_reconciliation,
    'roadRouteCoverage', v_road_coverage,
    'provenance', jsonb_build_object(
      'salesUpdatedAt', coalesce(v_sales_updated_at, now()),
      'cnpjBatchCompetencia', v_batch.competencia,
      'cnpjBatchProcessedAt', v_batch.processed_at,
      'cnpjBatchSource', coalesce(v_batch.source_name, 'Receita Federal · Dados Abertos do CNPJ'),
      'ibgeSource', 'IBGE · Localidades e Malhas Territoriais'
    ),
    'capabilities', jsonb_build_object(
      'canViewDetails', v_access.can_view_details,
      'canOpenSaleLinks', v_access.can_open_sales
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_commercial_exhibitor_origins_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_commercial_exhibitor_origins_summary(uuid) TO authenticated;

-- ── 8. RPC 2: Detalhe paginado e pesquisável por município (exige map.manage_sales ou map.manage_contracts) ──

CREATE OR REPLACE FUNCTION public.get_commercial_exhibitor_origins_municipality_detail(
  p_project_id uuid,
  p_ibge_code text,
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_access record;
  v_ibge text := btrim(coalesce(p_ibge_code, ''));
  v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_q_digits text := nullif(regexp_replace(coalesce(p_search, ''), '\D', '', 'g'), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_batch_id uuid;
  v_mun record;
  v_total integer;
  v_rows jsonb;
BEGIN
  SELECT * INTO v_access FROM app_private.commercial_origins_access(p_project_id);
  IF NOT v_access.can_view_details THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
  END IF;
  IF v_ibge !~ '^[0-9]{7}$' THEN
    RAISE EXCEPTION 'INVALID_IBGE_CODE';
  END IF;

  SELECT ibge_code, name, uf, seat_lat, seat_lng
    INTO v_mun
    FROM public.geo_municipalities
   WHERE ibge_code = v_ibge;
  IF v_mun.ibge_code IS NULL THEN
    RAISE EXCEPTION 'MUNICIPALITY_NOT_FOUND';
  END IF;

  SELECT id INTO v_batch_id
    FROM public.cnpj_registry_batches
   WHERE status = 'ACTIVE'
   ORDER BY promoted_at DESC NULLS LAST, processed_at DESC
   LIMIT 1;

  -- NUNCA retorna endereço de rua, telefone, e-mail, dados de sócios, CPF ou valor de contrato.
  WITH confirmed_items AS (
    SELECT
      o.id AS order_id,
      'PV-' || upper(left(o.id::text, 8)) AS order_reference,
      i.lot_id,
      o.buyer_name,
      o.buyer_trade_name,
      ex.name AS exhibitor_name,
      ex.trade_name AS exhibitor_trade_name,
      ex.document_normalized AS exhibitor_doc,
      public.normalize_validate_cnpj(coalesce(nullif(btrim(o.document_number), ''), nullif(btrim(s.document_number), ''))) AS contracted_cnpj
    FROM public.lot_sale_orders o
    JOIN public.lot_sale_order_items i ON i.order_id = o.id
    JOIN public.lot_sales s ON s.id = i.sale_id
    JOIN public.commercial_lots l ON l.id = i.lot_id
    LEFT JOIN public.commercial_exhibitors ex ON ex.id = o.exhibitor_id
    WHERE o.project_id = p_project_id
      AND o.status = 'CONFIRMED'
      AND o.reverted_at IS NULL
      AND i.contract_state = 'SIGNED'
      AND i.cancelled_at IS NULL
      AND s.status = 'CONFIRMED'
      AND s.reverted_at IS NULL
      AND l.project_id = p_project_id
      AND l.archived_at IS NULL
      AND l.cession_id IS NULL
  ),
  per_order AS (
    SELECT
      ci.contracted_cnpj,
      ci.order_id,
      ci.order_reference,
      count(DISTINCT ci.lot_id)::int AS order_lot_count
    FROM confirmed_items ci
    JOIN public.cnpj_establishment_origins eo
      ON eo.batch_id = v_batch_id
     AND eo.cnpj = ci.contracted_cnpj
     AND eo.resolution_status = 'CONFIRMED'
     AND eo.ibge_code = v_ibge
    GROUP BY ci.contracted_cnpj, ci.order_id, ci.order_reference
  ),
  grouped AS (
    SELECT
      ci.contracted_cnpj AS cnpj14,
      public.format_cnpj_br(ci.contracted_cnpj) AS cnpj_formatted,
      -- Razão social verificada (Receita Federal → pedido → expositor)
      coalesce(nullif(btrim(eo.razao_social), ''), max(nullif(btrim(ci.buyer_name), '')), max(nullif(btrim(ci.exhibitor_name), ''))) AS legal_name,
      -- Nome fantasia / comercial com máxima visibilidade (venda → expositor → Receita Federal)
      coalesce(
        max(nullif(btrim(ci.buyer_trade_name), '')),
        max(nullif(btrim(ci.exhibitor_trade_name), '')),
        nullif(btrim(eo.nome_fantasia), '')
      ) AS trade_name,
      count(DISTINCT ci.lot_id)::int AS lot_count,
      count(DISTINCT ci.order_id)::int AS order_count,
      bool_or(ci.exhibitor_doc IS NOT NULL AND ci.exhibitor_doc IS DISTINCT FROM ci.contracted_cnpj) AS has_doc_divergence,
      CASE WHEN v_access.can_open_sales THEN (
        SELECT jsonb_agg(jsonb_build_object(
          'orderId', po.order_id,
          'reference', po.order_reference,
          'lotCount', po.order_lot_count
        ) ORDER BY po.order_reference)
        FROM per_order po
        WHERE po.contracted_cnpj = ci.contracted_cnpj
      ) ELSE '[]'::jsonb END AS orders
    FROM confirmed_items ci
    JOIN public.cnpj_establishment_origins eo
      ON eo.batch_id = v_batch_id
     AND eo.cnpj = ci.contracted_cnpj
     AND eo.resolution_status = 'CONFIRMED'
     AND eo.ibge_code = v_ibge
    GROUP BY ci.contracted_cnpj, eo.razao_social, eo.nome_fantasia
  ),
  filtered AS (
    SELECT *
    FROM grouped g
    WHERE v_q IS NULL
       OR lower(coalesce(g.trade_name, '') || ' ' || coalesce(g.legal_name, '')) LIKE '%' || v_q || '%'
       OR (v_q_digits IS NOT NULL AND g.cnpj14 LIKE '%' || v_q_digits || '%')
  )
  SELECT
    (SELECT count(*)::int FROM filtered),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'cnpj', x.cnpj_formatted,
        'tradeName', x.trade_name,
        'legalName', x.legal_name,
        'displayName', coalesce(x.trade_name, x.legal_name, x.cnpj_formatted),
        'lotCount', x.lot_count,
        'orderCount', x.order_count,
        'exhibitorDocumentDivergence', x.has_doc_divergence,
        'orders', x.orders
      ) ORDER BY x.lot_count DESC, coalesce(x.trade_name, x.legal_name) ASC, x.cnpj14 ASC)
      FROM (
        SELECT * FROM filtered
        ORDER BY lot_count DESC, coalesce(trade_name, legal_name) ASC, cnpj14 ASC
        LIMIT v_limit OFFSET v_offset
      ) x
    ), '[]'::jsonb)
  INTO v_total, v_rows;

  RETURN jsonb_build_object(
    'municipality', jsonb_build_object(
      'ibgeCode', trim(v_mun.ibge_code),
      'name', v_mun.name,
      'uf', trim(v_mun.uf)
    ),
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'canOpenSaleLinks', v_access.can_open_sales,
    'rows', v_rows
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_commercial_exhibitor_origins_municipality_detail(uuid, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_commercial_exhibitor_origins_municipality_detail(uuid, text, text, integer, integer) TO authenticated;

-- ── 9. RPC 3: Geometrias rodoviárias em lote (carregado sob demanda no modo Rotas rodoviárias) ──

CREATE OR REPLACE FUNCTION public.get_commercial_exhibitor_origins_road_routes(p_project_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_access record;
  v_batch_id uuid;
  v_hq_ibge constant char(7) := '4317202';
  v_routes jsonb;
  v_missing jsonb;
  v_total_external integer;
  v_covered integer;
BEGIN
  SELECT * INTO v_access FROM app_private.commercial_origins_access(p_project_id);

  SELECT id INTO v_batch_id
    FROM public.cnpj_registry_batches
   WHERE status = 'ACTIVE'
   ORDER BY promoted_at DESC NULLS LAST, processed_at DESC
   LIMIT 1;

  WITH external_origins AS (
    SELECT DISTINCT m.ibge_code, m.name, m.uf
    FROM public.lot_sale_orders o
    JOIN public.lot_sale_order_items i ON i.order_id = o.id
    JOIN public.lot_sales s ON s.id = i.sale_id
    JOIN public.commercial_lots l ON l.id = i.lot_id
    JOIN public.cnpj_establishment_origins eo
      ON eo.batch_id = v_batch_id
     AND eo.cnpj = public.normalize_validate_cnpj(coalesce(nullif(btrim(o.document_number), ''), nullif(btrim(s.document_number), '')))
     AND eo.resolution_status = 'CONFIRMED'
    JOIN public.geo_municipalities m ON m.ibge_code = eo.ibge_code
    WHERE o.project_id = p_project_id
      AND o.status = 'CONFIRMED'
      AND o.reverted_at IS NULL
      AND i.contract_state = 'SIGNED'
      AND i.cancelled_at IS NULL
      AND s.status = 'CONFIRMED'
      AND s.reverted_at IS NULL
      AND l.project_id = p_project_id
      AND l.archived_at IS NULL
      AND l.cession_id IS NULL
      AND m.ibge_code <> v_hq_ibge
  )
  SELECT
    count(*)::int,
    count(rr.origin_ibge_code)::int,
    coalesce(jsonb_agg(jsonb_build_object(
      'ibgeCode', trim(eo.ibge_code),
      'distanceKm', round((rr.distance_meters / 1000.0)::numeric, 1),
      'durationSeconds', rr.duration_seconds,
      'provider', rr.provider,
      'datasetVersion', rr.dataset_version,
      'attribution', rr.attribution,
      'coordinates', rr.geometry_geojson->'coordinates'
    ) ORDER BY eo.uf, eo.name) FILTER (WHERE rr.origin_ibge_code IS NOT NULL), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object(
      'ibgeCode', trim(eo.ibge_code),
      'name', eo.name,
      'uf', trim(eo.uf)
    ) ORDER BY eo.uf, eo.name) FILTER (WHERE rr.origin_ibge_code IS NULL), '[]'::jsonb)
  INTO v_total_external, v_covered, v_routes, v_missing
  FROM external_origins eo
  LEFT JOIN public.origin_road_routes rr
    ON rr.origin_ibge_code = eo.ibge_code
   AND rr.destination_key = 'PARQUE_FENASOJA_SANTA_ROSA'
   AND rr.profile = 'driving';

  RETURN jsonb_build_object(
    'projectId', p_project_id,
    'destination', jsonb_build_object(
      'key', 'PARQUE_FENASOJA_SANTA_ROSA',
      'label', 'Parque de Exposições Alfredo Leandro Carlson · Santa Rosa/RS',
      'lat', -27.84502,
      'lng', -54.47892
    ),
    'totalExternalMunicipalities', v_total_external,
    'coveredMunicipalities', v_covered,
    'missingMunicipalities', v_missing,
    'routes', v_routes
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_commercial_exhibitor_origins_road_routes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_commercial_exhibitor_origins_road_routes(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
