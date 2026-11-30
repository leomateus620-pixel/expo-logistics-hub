BEGIN;

CREATE SCHEMA IF NOT EXISTS gastro_private;
REVOKE ALL ON SCHEMA gastro_private FROM PUBLIC, anon, authenticated;

-- Each operational edition explicitly designates its commercial project. The financial
-- budget period spans multiple years and is not a calendar for the days of the fair.
CREATE TABLE public.gastro_projects (
  project_id uuid PRIMARY KEY REFERENCES public.map_projects(id),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  edition integer NOT NULL CHECK (edition = 2028),
  starts_on date,
  ends_on date,
  version int NOT NULL DEFAULT 1,
  UNIQUE (org_id, edition), UNIQUE (project_id,org_id),
  CHECK ((starts_on IS NULL AND ends_on IS NULL) OR
    (starts_on IS NOT NULL AND ends_on IS NOT NULL AND ends_on >= starts_on
      AND extract(year FROM starts_on)=edition AND extract(year FROM ends_on)=edition))
);
INSERT INTO public.gastro_projects(project_id,org_id,edition)
 SELECT p.id,p.org_id,2028 FROM public.map_projects p JOIN public.map_segments s ON s.project_id=p.id
 WHERE p.id='0538d132-34dd-4347-a33c-526edac7339c' AND s.slug='gastronomia'
 AND p.org_id='985888b8-155f-4bbe-b6b9-6bef2893d99b' AND s.is_active AND NOT p.is_archived;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.gastro_projects) THEN RAISE EXCEPTION 'Projeto da Gastronomia 2028 não localizado'; END IF;
END $$;

CREATE FUNCTION public.gastro_accessible_projects() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT g.project_id FROM public.gastro_projects g
 JOIN public.map_projects p ON p.id=g.project_id AND p.org_id=g.org_id AND NOT p.is_archived
 JOIN public.org_members m ON m.org_id=g.org_id AND m.user_id=auth.uid() AND m.is_active
 WHERE m.role IN ('admin','gestor')
 OR EXISTS (SELECT FROM public.user_capabilities c WHERE c.org_id=m.org_id AND c.user_id=m.user_id
   AND c.capability IN ('gastronomia_access','admin_access','full_access'))
 OR EXISTS (SELECT FROM public.commission_people cp
   JOIN public.commission_responsibles r ON r.person_id=cp.id AND r.org_id=cp.org_id AND r.active
   JOIN public.commissions u ON u.id=r.commission_id AND u.org_id=cp.org_id
   WHERE cp.org_id=m.org_id AND cp.user_id=m.user_id AND u.slug='gastronomia'
     AND u.is_active AND u.is_official AND NOT u.is_legacy);
$$;
CREATE FUNCTION public.gastro_assert_project(p_project uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid;
BEGIN
 SELECT org_id INTO org FROM gastro_projects WHERE project_id=p_project
   AND project_id IN (SELECT public.gastro_accessible_projects());
 IF org IS NULL THEN RAISE EXCEPTION 'Acesso à Gastronomia indisponível' USING ERRCODE='42501'; END IF;
 RETURN org;
END $$;

-- Keep the installed gates for all existing map commissions. Add official Gastronomia
-- membership only for the designated project and the Gastronomia segment.
CREATE OR REPLACE FUNCTION public.map_can_access_segment(_segment_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS (SELECT FROM public.map_segments segment JOIN public.map_projects project ON project.id=segment.project_id
 WHERE segment.id=_segment_id AND segment.is_active AND NOT project.is_archived
 AND public.is_org_member(auth.uid(),project.org_id) AND (
   public.get_user_org_role(auth.uid(),project.org_id) IN ('admin','gestor')
   OR EXISTS (SELECT FROM public.user_capabilities c WHERE c.user_id=auth.uid() AND c.org_id=project.org_id
     AND c.capability IN (segment.required_capability,'full_access','admin_access'))
   OR (segment.slug='gastronomia' AND segment.project_id IN (SELECT public.gastro_accessible_projects()))
 ));
$$;

-- Keep the official exhibitor ID even for supply-only operators. Operational contact
-- overrides do not change the commercial directory, orders, contracts or lot status.
CREATE TABLE public.gastro_suppliers (
  project_id uuid NOT NULL REFERENCES public.gastro_projects(project_id), supplier_id uuid NOT NULL REFERENCES public.commercial_exhibitors(id),
  trade_name text, legal_name text, responsible text, address text, phone text, email text, supply_type text,
  version integer NOT NULL DEFAULT 1, created_by uuid NOT NULL DEFAULT auth.uid(), updated_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), archived_at timestamptz,
  PRIMARY KEY(project_id,supplier_id)
);
CREATE TABLE public.gastro_operator_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.gastro_projects(project_id),
  lot_id uuid NOT NULL REFERENCES public.commercial_lots(id), supplier_id uuid NOT NULL REFERENCES public.commercial_exhibitors(id),
  starts_on date NOT NULL, ends_on date CHECK (ends_on >= starts_on),
  created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
  ended_by uuid, updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id,lot_id,starts_on)
);
CREATE UNIQUE INDEX gastro_operator_one_open ON public.gastro_operator_links(project_id,lot_id) WHERE ends_on IS NULL;
CREATE INDEX gastro_operator_supplier ON public.gastro_operator_links(project_id,supplier_id,starts_on);
CREATE TABLE public.gastro_catalog_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.gastro_projects(project_id),
  request_id uuid NOT NULL, actor_id uuid NOT NULL DEFAULT auth.uid(), at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL, supplier_id uuid REFERENCES public.commercial_exhibitors(id), lot_id uuid REFERENCES public.commercial_lots(id),
  payload jsonb NOT NULL, result jsonb NOT NULL, UNIQUE(project_id,actor_id,request_id)
);
CREATE INDEX gastro_catalog_history_date ON public.gastro_catalog_history(project_id,at);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['gastro_projects','gastro_suppliers','gastro_operator_links','gastro_catalog_history'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',rel);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',rel);
   EXECUTE format('GRANT SELECT ON public.%I TO authenticated',rel);
   EXECUTE format('CREATE POLICY gastro_scoped_read ON public.%I FOR SELECT TO authenticated USING (project_id IN (SELECT public.gastro_accessible_projects()))',rel);
 END LOOP;
END $$;

CREATE FUNCTION public.gastro_context(p_org uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT to_jsonb(g) FROM public.gastro_projects g WHERE g.org_id=p_org AND g.project_id IN (SELECT public.gastro_accessible_projects());
$$;
CREATE FUNCTION public.gastro_set_calendar(p_project uuid,p_start date,p_end date,p_version int) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.gastro_assert_project(p_project);
 IF p_start IS NULL OR p_end IS NULL THEN RAISE EXCEPTION 'Informe início e fim'; END IF;
 UPDATE gastro_projects g SET starts_on=p_start,ends_on=p_end,version=g.version+1
 WHERE project_id=p_project AND version=p_version RETURNING to_jsonb(g) INTO result;
 IF result IS NULL THEN RAISE EXCEPTION 'Calendário alterado por outra pessoa. Atualize a página.'; END IF;
 INSERT INTO gastro_catalog_history(project_id,request_id,kind,payload,result)
 VALUES(p_project,gen_random_uuid(),'calendario',jsonb_build_object('version',p_version),result);
 RETURN result;
END $$;

-- Narrow current commercial projection. Only a live item, sale and order can resolve
-- an exhibitor. A package component has no separately assigned contracted amount.
CREATE VIEW gastro_private.points WITH (security_invoker=true) AS
 SELECT l.project_id,l.id,l.entity_id,l.public_identifier,coalesce(nullif(l.display_name,''),e.name) name,
   l.food_type,l.display_order,l.status,l.updated_at,l.commercial_package_role package_role,
   a.id structure_id,a.public_identifier structure_code,a.name structure_name,a.classification structure_type,
   coalesce(a.description,'') physical_reference,
   CASE WHEN jsonb_typeof(e.metadata->'gastronomyMarkerPosition')='array' OR
      e.metadata->>'gastronomyMarkerPosition'='structure-roof' THEN 'Marcador do ponto' ELSE 'Âncora da estrutura' END AS "precision",
   l.price_source->>'workbook' price_workbook,l.price_source->>'sheet' price_sheet,l.price_source->>'cell' price_cell,
   CASE WHEN l.commercial_package_role='COMPONENT' THEN NULL ELSE current_price.base_price END reference_price,
   deal.order_id,deal.contract_state,deal.pricing_stage stage,
   CASE WHEN l.commercial_package_role='COMPONENT' THEN NULL ELSE deal.item_total END contracted,
   c.id cession_id, c.beneficiary cession_beneficiary,
   coalesce(deal.exhibitor_id,c.exhibitor_id) commercial_operator_id,
   coalesce(deal.sale_date, (c.created_at AT TIME ZONE 'America/Sao_Paulo')::date) contracted_on
 FROM public.commercial_lots l JOIN public.map_entities e ON e.id=l.entity_id AND e.project_id=l.project_id
 JOIN public.map_segments s ON s.id=e.segment_id AND s.project_id=l.project_id AND s.slug='gastronomia' AND s.is_active
 JOIN public.map_entities a ON a.id=e.parent_entity_id AND a.project_id=l.project_id AND NOT a.is_archived
 LEFT JOIN public.commercial_space_cessions c ON c.id=l.cession_id AND c.project_id=l.project_id
 LEFT JOIN LATERAL (
   SELECT p.base_price FROM public.lot_prices p WHERE p.lot_id=l.id AND p.is_active AND p.pricing_mode='FIXED_TOTAL'
   ORDER BY p.created_at DESC,p.id LIMIT 1
 ) current_price ON true
 LEFT JOIN LATERAL (
   SELECT o.id order_id,i.contract_state,i.pricing_stage,i.item_total,o.exhibitor_id,ls.sale_date
   FROM public.lot_sale_order_items i
   JOIN public.lot_sales ls ON ls.id=i.sale_id AND ls.lot_id=i.lot_id AND ls.status IN ('OPEN','CONFIRMED') AND ls.reverted_at IS NULL
   JOIN public.lot_sale_orders o ON o.id=i.order_id AND o.project_id=l.project_id AND o.reverted_at IS NULL AND o.status<>'REVERTED'
   WHERE i.lot_id=coalesce(l.commercial_package_principal_lot_id,l.id) AND i.cancelled_at IS NULL
   AND i.contract_state IN ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED')
   ORDER BY i.created_at DESC,i.id LIMIT 1
 ) deal ON true
 WHERE l.commercial_unit='FOOD_POINT' AND NOT e.is_archived AND l.archived_at IS NULL AND e.classification='FOOD_POINT';

CREATE FUNCTION gastro_private.point_rows(p_project uuid,p_day date) RETURNS TABLE(point jsonb)
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT to_jsonb(p)||jsonb_build_object(
   'operator_id',operator.id,'operator_name',coalesce(profile.trade_name,operator.trade_name,profile.legal_name,operator.name),
   'commercial_operator_name',coalesce(commercial.trade_name,commercial.name),
   'link_id',ln.id,'link_since',ln.starts_on,'link_until',ln.ends_on,
   'operator_conflict',coalesce(ln.supplier_id<>p.commercial_operator_id,false)
 ) FROM gastro_private.points p
 LEFT JOIN LATERAL (SELECT * FROM public.gastro_operator_links link WHERE link.project_id=p.project_id AND link.lot_id=p.id
   AND link.starts_on<=p_day ORDER BY link.starts_on DESC LIMIT 1) last_link ON true
 LEFT JOIN public.gastro_operator_links ln ON ln.id=last_link.id AND (ln.ends_on IS NULL OR ln.ends_on>=p_day)
 LEFT JOIN public.gastro_projects g ON g.project_id=p.project_id
 LEFT JOIN public.commercial_exhibitors commercial ON commercial.id=p.commercial_operator_id AND commercial.org_id=g.org_id
 LEFT JOIN public.commercial_exhibitors operator ON operator.id=CASE WHEN last_link.id IS NOT NULL THEN ln.supplier_id
   WHEN p.contracted_on<=p_day THEN commercial.id END AND operator.org_id=g.org_id
 LEFT JOIN public.gastro_suppliers profile ON profile.project_id=p.project_id AND profile.supplier_id=operator.id
 WHERE p.project_id=p_project;
$$;
CREATE FUNCTION public.gastro_point_operator(p_project uuid,p_lot uuid,p_day date)
RETURNS TABLE(operator_id uuid,operator_name text,point_name text,structure_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM public.gastro_assert_project(p_project);
 RETURN QUERY SELECT (point->>'operator_id')::uuid,point->>'operator_name',point->>'name',point->>'structure_name'
 FROM gastro_private.point_rows(p_project,p_day) WHERE (point->>'id')::uuid=p_lot;
END $$;

CREATE FUNCTION gastro_private.supplier_ids(p_project uuid,p_day date) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT supplier_id FROM public.gastro_suppliers WHERE project_id=p_project AND archived_at IS NULL AND
   (created_at AT TIME ZONE 'America/Sao_Paulo')::date <=p_day
 UNION SELECT (point->>'operator_id')::uuid FROM gastro_private.point_rows(p_project,p_day) WHERE point->>'operator_id' IS NOT NULL
 UNION SELECT commercial_operator_id FROM gastro_private.points WHERE project_id=p_project AND commercial_operator_id IS NOT NULL AND contracted_on<=p_day;
$$;
CREATE FUNCTION public.gastro_catalog(p_project uuid,p_day date,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid; points jsonb; suppliers jsonb;
BEGIN
 org:=public.gastro_assert_project(p_project);
 IF p_day IS NULL OR p_offset<0 OR p_limit NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Consulta inválida'; END IF;
 SELECT coalesce(jsonb_agg(point),'[]') INTO points FROM (
  SELECT point FROM gastro_private.point_rows(p_project,p_day)
  ORDER BY point->>'structure_name',(point->>'display_order')::integer,point->>'id' LIMIT p_limit OFFSET p_offset
 ) rows;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO suppliers FROM (
   SELECT x.id,coalesce(s.legal_name,x.name) name,coalesce(s.trade_name,x.trade_name) trade_name,
   x.document_number,coalesce(s.phone,x.phone) phone,coalesce(s.email,x.email) email,
   s.responsible,s.address,s.supply_type,coalesce(s.version,0) version,s.updated_at
   FROM public.commercial_exhibitors x LEFT JOIN public.gastro_suppliers s ON s.project_id=p_project AND s.supplier_id=x.id
   WHERE x.org_id=org AND x.id IN (SELECT gastro_private.supplier_ids(p_project,p_day))
   ORDER BY coalesce(s.trade_name,x.trade_name,s.legal_name,x.name),x.id LIMIT p_limit OFFSET p_offset
 ) v;
 RETURN jsonb_build_object('points',points,'suppliers',suppliers,'consulted_at',now());
END $$;

-- Exact normalized document lookup permits reuse without revealing a general exhibitor directory.
CREATE FUNCTION public.gastro_find_document(p_project uuid,p_document text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid;
BEGIN
 org:=public.gastro_assert_project(p_project);
 RETURN (SELECT jsonb_build_object('id',x.id,'name',x.name,'trade_name',x.trade_name,'document_number',x.document_number,'version',coalesce(s.version,0))
  FROM commercial_exhibitors x LEFT JOIN gastro_suppliers s ON s.project_id=p_project AND s.supplier_id=x.id WHERE x.org_id=org AND x.document_normalized=regexp_replace(p_document,'\D','','g')
  AND length(regexp_replace(p_document,'\D','','g')) IN (11,14));
END $$;

-- Existing exhibitors may have legacy documents accepted by the commercial system.
-- New entrants must pass both Brazilian verification digits.
CREATE FUNCTION gastro_private.valid_document(doc text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog,pg_temp AS $$
DECLARE n integer:=length(doc); pass int; idx int; weight int; total int; digit int;
BEGIN
 IF doc !~ '^[0-9]+$' OR n NOT IN (11,14) OR doc=repeat(left(doc,1),n) THEN RETURN false; END IF;
 FOR pass IN n-2..n-1 LOOP
   total:=0;
   FOR idx IN 1..pass LOOP
     weight:=CASE WHEN n=11 THEN pass+2-idx ELSE mod(pass-idx,8)+2 END;
     total:=total+substr(doc,idx,1)::int*weight;
   END LOOP;
   digit:=CASE WHEN total%11<2 THEN 0 ELSE 11-total%11 END;
   IF digit<>substr(doc,pass+1,1)::int THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;

CREATE FUNCTION public.gastro_save_catalog(p_project uuid,p_request uuid,p_kind text,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid; previous gastro_catalog_history%rowtype; supplier uuid; lot uuid; doc text; profile_version integer;
  start_day date; end_day date; last_link gastro_operator_links%rowtype; result jsonb; expected_link uuid; actor uuid:=auth.uid();
BEGIN
 org:=public.gastro_assert_project(p_project);
 IF p_request IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>16000 THEN RAISE EXCEPTION 'Operação inválida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_project::text||p_request::text,0));
 SELECT * INTO previous FROM gastro_catalog_history WHERE project_id=p_project AND request_id=p_request AND actor_id=actor;
 IF FOUND THEN
   IF previous.payload<>p_data OR previous.kind<>p_kind THEN RAISE EXCEPTION 'A chave já foi utilizada em outra operação'; END IF;
   RETURN previous.result;
 END IF;
 IF p_kind='fornecedor' THEN
   doc:=regexp_replace(coalesce(p_data->>'document_number',''),'\D','','g');
   IF length(doc) NOT IN (11,14) OR length(trim(coalesce(p_data->>'name','')))<2 OR nullif(trim(p_data->>'supply_type'),'') IS NULL
      THEN RAISE EXCEPTION 'Preencha documento, razão social e tipo de fornecimento'; END IF;
   IF nullif(trim(p_data->>'email'),'') IS NOT NULL AND p_data->>'email' !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(org::text||doc,0));
   SELECT id INTO supplier FROM commercial_exhibitors WHERE org_id=org AND document_normalized=doc;
   IF supplier IS NULL THEN
     IF NOT gastro_private.valid_document(doc) THEN RAISE EXCEPTION 'CPF ou CNPJ inválido'; END IF;
     IF p_data->>'supplier_id' IS NOT NULL THEN RAISE EXCEPTION 'Documento divergente'; END IF;
     INSERT INTO commercial_exhibitors(org_id,name,trade_name,document_number,document_normalized,created_by,updated_by)
     VALUES(org,trim(p_data->>'name'),nullif(trim(p_data->>'trade_name'),''),trim(p_data->>'document_number'),doc,actor,actor)
     ON CONFLICT (org_id,document_normalized) DO NOTHING RETURNING id INTO supplier;
     IF supplier IS NULL THEN RAISE EXCEPTION 'Documento cadastrado simultaneamente. Use o fornecedor existente.'; END IF;
   ELSIF supplier IS DISTINCT FROM (p_data->>'supplier_id')::uuid THEN RAISE EXCEPTION 'Use o fornecedor existente para este documento';
   END IF;
   SELECT version INTO profile_version FROM gastro_suppliers WHERE project_id=p_project AND supplier_id=supplier FOR UPDATE;
   IF coalesce(profile_version,0) IS DISTINCT FROM (p_data->>'version')::int THEN RAISE EXCEPTION 'Cadastro alterado. Reabra a ficha.'; END IF;
   INSERT INTO gastro_suppliers AS s(project_id,supplier_id,trade_name,legal_name,responsible,address,phone,email,supply_type)
   VALUES(p_project,supplier,nullif(trim(p_data->>'trade_name'),''),trim(p_data->>'name'),nullif(trim(p_data->>'responsible'),''),
     nullif(trim(p_data->>'address'),''),nullif(trim(p_data->>'phone'),''),nullif(trim(p_data->>'email'),''),trim(p_data->>'supply_type'))
   ON CONFLICT(project_id,supplier_id) DO UPDATE SET trade_name=excluded.trade_name,legal_name=excluded.legal_name,responsible=excluded.responsible,
    address=excluded.address,phone=excluded.phone,email=excluded.email,supply_type=excluded.supply_type,archived_at=NULL,version=s.version+1,updated_at=now(),updated_by=actor;
   IF nullif(p_data->>'lot_id','') IS NOT NULL THEN
     lot:=(p_data->>'lot_id')::uuid;
     PERFORM public.gastro_save_catalog(p_project,gen_random_uuid(),'vinculo',jsonb_build_object(
       'supplier_id',supplier,'lot_id',lot,'starts_on',p_data->>'starts_on','expected_link',p_data->>'expected_link'));
   END IF;
 ELSIF p_kind='arquivar' THEN
   supplier:=(p_data->>'supplier_id')::uuid;
   IF EXISTS (SELECT FROM gastro_private.points WHERE project_id=p_project AND commercial_operator_id=supplier)
     OR EXISTS (SELECT FROM gastro_operator_links WHERE project_id=p_project AND supplier_id=supplier AND coalesce(ends_on,'infinity')>=current_date)
     THEN RAISE EXCEPTION 'Encerre os vínculos ativos antes de arquivar'; END IF;
   UPDATE gastro_suppliers SET archived_at=now(),version=version+1,updated_at=now(),updated_by=actor
   WHERE project_id=p_project AND supplier_id=supplier AND archived_at IS NULL AND version=(p_data->>'version')::int;
   IF NOT FOUND THEN RAISE EXCEPTION 'Cadastro alterado ou indisponível'; END IF;
 ELSIF p_kind IN ('vinculo','encerrar_vinculo') THEN
   supplier:=(p_data->>'supplier_id')::uuid; lot:=(p_data->>'lot_id')::uuid;
   start_day:=(p_data->>'starts_on')::date; end_day:=(p_data->>'ends_on')::date; expected_link:=(p_data->>'expected_link')::uuid;
   IF lot IS NULL OR NOT EXISTS (SELECT FROM gastro_private.points WHERE project_id=p_project AND id=lot) THEN RAISE EXCEPTION 'Ponto inválido'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(p_project::text||lot::text,0));
   SELECT * INTO last_link FROM gastro_operator_links WHERE project_id=p_project AND lot_id=lot ORDER BY starts_on DESC LIMIT 1 FOR UPDATE;
   IF last_link.ends_on IS NULL AND last_link.id IS DISTINCT FROM expected_link THEN RAISE EXCEPTION 'Vínculo alterado. Reabra o ponto.'; END IF;
   IF p_kind='encerrar_vinculo' THEN
     IF last_link.id IS NULL OR last_link.ends_on IS NOT NULL OR end_day IS NULL OR end_day<last_link.starts_on OR extract(year FROM end_day)>2028
       THEN RAISE EXCEPTION 'Período de encerramento inválido'; END IF;
     UPDATE gastro_operator_links SET ends_on=end_day,ended_by=actor,updated_at=now() WHERE id=last_link.id;
     supplier:=last_link.supplier_id;
   ELSE
     IF start_day IS NULL OR extract(year FROM start_day)>2028 OR (end_day IS NOT NULL AND (end_day<start_day OR extract(year FROM end_day)>2028))
        OR (last_link.id IS NOT NULL AND start_day<=coalesce(last_link.ends_on,last_link.starts_on))
       THEN RAISE EXCEPTION 'Período do vínculo sobreposto ou inválido'; END IF;
     IF supplier IS NULL OR NOT EXISTS(SELECT FROM commercial_exhibitors x WHERE x.id=supplier AND x.org_id=org
       AND x.id IN (SELECT gastro_private.supplier_ids(p_project,greatest(current_date,start_day))))
       THEN RAISE EXCEPTION 'Cadastre o fornecedor na Gastronomia'; END IF;
     IF last_link.id IS NOT NULL AND last_link.ends_on IS NULL THEN
       UPDATE gastro_operator_links SET ends_on=start_day-1,ended_by=actor,updated_at=now() WHERE id=last_link.id;
     END IF;
     INSERT INTO gastro_operator_links(project_id,lot_id,supplier_id,starts_on,ends_on)
     VALUES(p_project,lot,supplier,start_day,end_day);
   END IF;
 ELSE RAISE EXCEPTION 'Operação desconhecida'; END IF;
 result:=jsonb_build_object('supplier_id',supplier,'lot_id',lot,'request_id',p_request);
 INSERT INTO gastro_catalog_history(project_id,request_id,kind,supplier_id,lot_id,payload,result)
 VALUES(p_project,p_request,p_kind,supplier,lot,p_data,result);
 RETURN result;
END $$;

CREATE FUNCTION public.gastro_catalog_changes(p_project uuid,p_from date,p_to date,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE org uuid;
BEGIN
 org:=public.gastro_assert_project(p_project);
 IF p_to<p_from OR p_offset<0 OR p_limit NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Consulta inválida'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(page)) FROM (
   SELECT h.id,h.kind,h.at,h.actor_id,coalesce(nullif(m.nome_exibicao,''),p.full_name,h.actor_id::text) actor,
    h.supplier_id,h.lot_id,h.payload->>'starts_on' starts_on,h.payload->>'ends_on' ends_on
   FROM public.gastro_catalog_history h LEFT JOIN public.org_members m ON m.org_id=org AND m.user_id=h.actor_id
   LEFT JOIN public.profiles p ON p.user_id=h.actor_id
   WHERE h.project_id=p_project AND h.at>=(p_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
     AND h.at<((p_to+1)::timestamp AT TIME ZONE 'America/Sao_Paulo') ORDER BY h.at DESC,h.id LIMIT p_limit OFFSET p_offset
 ) page),'[]');
END $$;

DO $$
DECLARE f regprocedure;
BEGIN
 FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE (n.nspname='public' AND p.proname IN ('gastro_accessible_projects','gastro_assert_project','gastro_context','gastro_set_calendar',
     'gastro_point_operator','gastro_catalog','gastro_find_document','gastro_save_catalog','gastro_catalog_changes'))
     OR n.nspname='gastro_private' LOOP
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f);
   IF (SELECT pronamespace='public'::regnamespace FROM pg_proc WHERE oid=f) THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f); END IF;
 END LOOP;
END $$;
COMMIT;
