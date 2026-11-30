BEGIN;

-- Operations are immutable. The request receipt, catalog change, movement and
-- its items commit together. The server resolves scope and recorder identity.
CREATE TABLE public.gastro_beverage_operations (
  project_id uuid NOT NULL REFERENCES public.gastro_projects(project_id),
  id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('destination','product','pack','out','return','archive')),
  actor_id uuid NOT NULL,
  actor_name text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL,
  PRIMARY KEY(project_id,id)
);
CREATE TABLE public.gastro_beverage_destinations (
  project_id uuid NOT NULL, id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  park_reference text NOT NULL CHECK (length(trim(park_reference)) BETWEEN 1 AND 250),
  responsible text NOT NULL CHECK (length(trim(responsible)) BETWEEN 1 AND 160),
  structure_id uuid REFERENCES public.map_entities(id),
  commission_id uuid REFERENCES public.commissions(id),
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY(project_id,id),
  FOREIGN KEY(project_id,id) REFERENCES public.gastro_beverage_operations(project_id,id)
);
CREATE UNIQUE INDEX gastro_beverage_destination_name ON public.gastro_beverage_destinations(project_id,lower(name)) WHERE NOT archived;
CREATE TABLE public.gastro_beverage_products (
  project_id uuid NOT NULL, id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  category text NOT NULL CHECK (category IN ('agua','refrigerante','energetico','suco','cerveja','chope','outra')),
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY(project_id,id),
  FOREIGN KEY(project_id,id) REFERENCES public.gastro_beverage_operations(project_id,id)
);
CREATE UNIQUE INDEX gastro_beverage_product_name ON public.gastro_beverage_products(project_id,lower(name)) WHERE NOT archived;
CREATE TABLE public.gastro_beverage_packs (
  project_id uuid NOT NULL, id uuid NOT NULL, product_id uuid NOT NULL,
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 160),
  shipping_unit text NOT NULL CHECK (shipping_unit IN ('fardo','caixa','barril','unidade')),
  content numeric(12,3) NOT NULL CHECK (content>0 AND content<'Infinity'),
  unit text NOT NULL CHECK (unit IN ('un','L')),
  archived boolean NOT NULL DEFAULT false,
  CHECK (unit<>'un' OR content=trunc(content)),
  PRIMARY KEY(project_id,id),
  FOREIGN KEY(project_id,id) REFERENCES public.gastro_beverage_operations(project_id,id),
  FOREIGN KEY(project_id,product_id) REFERENCES public.gastro_beverage_products(project_id,id)
);
CREATE UNIQUE INDEX gastro_beverage_pack_identity ON public.gastro_beverage_packs
  (project_id,product_id,lower(label),shipping_unit,content,unit) WHERE NOT archived;
CREATE TABLE public.gastro_beverage_movements (
  project_id uuid NOT NULL, id uuid NOT NULL, destination_id uuid NOT NULL,
  direction text NOT NULL CHECK (direction IN ('out','return')),
  original_id uuid,
  day date NOT NULL, at_time time NOT NULL,
  dispatcher text NOT NULL CHECK (length(trim(dispatcher)) BETWEEN 1 AND 160),
  recipient text NOT NULL CHECK (length(trim(recipient)) BETWEEN 1 AND 160),
  supplier_id uuid REFERENCES public.commercial_exhibitors(id),
  origin text CHECK (length(origin)<=200), invoice text CHECK (length(invoice)<=120),
  PRIMARY KEY(project_id,id),
  FOREIGN KEY(project_id,id) REFERENCES public.gastro_beverage_operations(project_id,id),
  FOREIGN KEY(project_id,destination_id) REFERENCES public.gastro_beverage_destinations(project_id,id),
  FOREIGN KEY(project_id,original_id) REFERENCES public.gastro_beverage_movements(project_id,id),
  CHECK ((direction='return')=(original_id IS NOT NULL))
);
CREATE INDEX gastro_beverage_period ON public.gastro_beverage_movements(project_id,day,id);
CREATE INDEX gastro_beverage_destination_day ON public.gastro_beverage_movements(project_id,destination_id,day,id);
CREATE INDEX gastro_beverage_return_source ON public.gastro_beverage_movements(project_id,original_id) WHERE original_id IS NOT NULL;
CREATE INDEX gastro_beverage_commission ON public.gastro_beverage_destinations(project_id,commission_id) WHERE commission_id IS NOT NULL;
CREATE TABLE public.gastro_beverage_lines (
  project_id uuid NOT NULL, movement_id uuid NOT NULL, pack_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
  content numeric(12,3) NOT NULL CHECK(content>0),
  unit text NOT NULL CHECK (unit IN ('un','L')),
  unit_cost numeric(14,4) CHECK (unit_cost>=0 AND unit_cost<'Infinity'),
  cost_basis text CHECK (cost_basis IN ('volume','conteudo')),
  cost_brl numeric(16,2) CHECK(cost_brl>=0),
  CHECK ((unit_cost IS NULL)=(cost_basis IS NULL) AND (cost_brl IS NULL)=(unit_cost IS NULL)),
  PRIMARY KEY(project_id,movement_id,pack_id),
  FOREIGN KEY(project_id,movement_id) REFERENCES public.gastro_beverage_movements(project_id,id),
  FOREIGN KEY(project_id,pack_id) REFERENCES public.gastro_beverage_packs(project_id,id)
);
DO $policies$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['operations','destinations','products','packs','movements','lines'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY','gastro_beverage_'||tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated','gastro_beverage_'||tbl);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated','gastro_beverage_'||tbl);
    EXECUTE format('CREATE POLICY gastro_beverage_scope ON public.%I FOR SELECT TO authenticated USING(project_id IN (SELECT public.gastro_accessible_projects()))','gastro_beverage_'||tbl);
  END LOOP;
END $policies$;

CREATE FUNCTION public.gastro_beverage_save(p_project uuid,p_request uuid,p_kind text,p_input jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE
  v_org uuid := public.gastro_assert_project(p_project);
  v_actor uuid := auth.uid();
  v_previous public.gastro_beverage_operations%ROWTYPE;
  v_pack public.gastro_beverage_packs%ROWTYPE;
  v_original public.gastro_beverage_movements%ROWTYPE;
  v_line public.gastro_beverage_lines%ROWTYPE;
  v_dest uuid := nullif(p_input->>'destination_id','')::uuid;
  v_structure uuid := nullif(p_input->>'structure_id','')::uuid;
  v_commission uuid := nullif(p_input->>'commission_id','')::uuid;
  v_supplier uuid := nullif(p_input->>'supplier_id','')::uuid;
  v_original_id uuid := nullif(p_input->>'original_id','')::uuid;
  v_day date := (p_input->>'day')::date;
  v_actor_name text; v_origin text; v_item jsonb; v_quantity integer; v_returned integer;
  v_unit_cost numeric(14,4); v_base text; v_cost numeric(16,2); v_factor numeric;
BEGIN
  IF v_actor IS NULL OR p_request IS NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Operação inválida.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_project::text||p_request::text,0));
  SELECT * INTO v_previous FROM public.gastro_beverage_operations WHERE project_id=p_project AND id=p_request;
  IF FOUND THEN
    IF (v_previous.actor_id,v_previous.kind,v_previous.payload) IS DISTINCT FROM (v_actor,p_kind,p_input) THEN
      RAISE EXCEPTION 'Identificador já usado para outra operação.';
    END IF;
    RETURN p_request;
  END IF;
  SELECT coalesce(nullif(trim(full_name),''),v_actor::text) INTO v_actor_name FROM public.profiles WHERE user_id=v_actor;
  INSERT INTO public.gastro_beverage_operations(project_id,id,kind,actor_id,actor_name,payload)
    VALUES(p_project,p_request,p_kind,v_actor,coalesce(v_actor_name,v_actor::text),p_input);
  CASE p_kind
  WHEN 'destination' THEN
    IF v_structure IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.map_entities s WHERE s.project_id=p_project AND s.id=v_structure
      AND NOT s.is_archived AND EXISTS(SELECT 1 FROM public.map_entities e WHERE e.project_id=p_project AND e.parent_entity_id=s.id
        AND e.classification='FOOD_POINT' AND NOT e.is_archived)) THEN RAISE EXCEPTION 'Selecione uma estrutura da Gastronomia.'; END IF;
    IF v_commission IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commissions WHERE id=v_commission AND org_id=v_org AND is_official AND is_active AND NOT is_legacy)
      THEN RAISE EXCEPTION 'Selecione uma comissão ativa da edição.'; END IF;
    INSERT INTO public.gastro_beverage_destinations(project_id,id,name,park_reference,responsible,structure_id,commission_id)
      VALUES(p_project,p_request,trim(p_input->>'name'),trim(p_input->>'park_reference'),trim(p_input->>'responsible'),v_structure,v_commission);
  WHEN 'product' THEN
    INSERT INTO public.gastro_beverage_products(project_id,id,name,category)
      VALUES(p_project,p_request,trim(p_input->>'name'),p_input->>'category');
  WHEN 'pack' THEN
    PERFORM 1 FROM public.gastro_beverage_products WHERE project_id=p_project AND id=(p_input->>'product_id')::uuid AND NOT archived FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Bebida indisponível.'; END IF;
    INSERT INTO public.gastro_beverage_packs(project_id,id,product_id,label,shipping_unit,content,unit)
      VALUES(p_project,p_request,(p_input->>'product_id')::uuid,trim(p_input->>'label'),p_input->>'shipping_unit',(p_input->>'content')::numeric,p_input->>'unit');
  WHEN 'archive' THEN
    CASE p_input->>'entity'
      WHEN 'destination' THEN UPDATE public.gastro_beverage_destinations SET archived=true WHERE project_id=p_project AND id=(p_input->>'id')::uuid AND NOT archived;
      WHEN 'pack' THEN UPDATE public.gastro_beverage_packs SET archived=true WHERE project_id=p_project AND id=(p_input->>'id')::uuid AND NOT archived;
      WHEN 'product' THEN UPDATE public.gastro_beverage_products SET archived=true WHERE project_id=p_project AND id=(p_input->>'id')::uuid AND NOT archived;
      ELSE RAISE EXCEPTION 'Cadastro inválido.';
    END CASE;
    IF NOT FOUND THEN RAISE EXCEPTION 'O cadastro já mudou. Atualize a lista.'; END IF;
  WHEN 'out','return' THEN
    IF NOT EXISTS(SELECT 1 FROM public.gastro_projects WHERE project_id=p_project AND extract(year FROM v_day)=edition
      AND (starts_on IS NULL OR v_day>=starts_on) AND (ends_on IS NULL OR v_day<=ends_on)) THEN
      RAISE EXCEPTION 'Confira a data operacional e o calendário da edição.';
    END IF;
    IF jsonb_typeof(p_input->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'lines') NOT BETWEEN 1 AND 100
      THEN RAISE EXCEPTION 'Informe de 1 a 100 apresentações.'; END IF;
    IF p_kind='return' THEN
      SELECT * INTO v_original FROM public.gastro_beverage_movements WHERE project_id=p_project AND id=v_original_id AND direction='out' FOR UPDATE;
      IF NOT FOUND OR v_original.destination_id IS DISTINCT FROM v_dest OR (v_day,(p_input->>'at_time')::time)<(v_original.day,v_original.at_time)
        THEN RAISE EXCEPTION 'Confira a entrega de origem, o destino e a data do retorno.'; END IF;
      v_supplier:=v_original.supplier_id; v_origin:=v_original.origin;
    ELSE
      PERFORM 1 FROM public.gastro_beverage_destinations WHERE project_id=p_project AND id=v_dest AND NOT archived FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Destino indisponível.'; END IF;
      v_origin:=nullif(trim(p_input->>'origin'),'');
      IF v_supplier IS NOT NULL THEN
        IF v_supplier NOT IN(SELECT gastro_private.supplier_ids(p_project,v_day)) THEN RAISE EXCEPTION 'Fornecedor indisponível para esta edição.'; END IF;
        SELECT coalesce(nullif(trim(trade_name),''),name) INTO STRICT v_origin FROM public.commercial_exhibitors WHERE id=v_supplier AND org_id=v_org;
      END IF;
    END IF;
    INSERT INTO public.gastro_beverage_movements(project_id,id,destination_id,direction,original_id,day,at_time,dispatcher,recipient,supplier_id,origin,invoice)
      VALUES(p_project,p_request,v_dest,p_kind,v_original_id,v_day,(p_input->>'at_time')::time,trim(p_input->>'dispatcher'),trim(p_input->>'recipient'),v_supplier,v_origin,nullif(trim(p_input->>'invoice'),''));
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_input->'lines') LOOP
      v_quantity:=(v_item->>'quantity')::integer;
      IF v_quantity IS NULL OR v_quantity NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Informe uma quantidade inteira positiva.'; END IF;
      IF p_kind='out' THEN
        SELECT p.* INTO v_pack FROM public.gastro_beverage_packs p JOIN public.gastro_beverage_products b ON (b.project_id,b.id)=(p.project_id,p.product_id)
          WHERE p.project_id=p_project AND p.id=(v_item->>'pack_id')::uuid AND NOT p.archived AND NOT b.archived FOR SHARE OF p,b;
        IF NOT FOUND THEN RAISE EXCEPTION 'Apresentação indisponível.'; END IF;
        v_unit_cost:=nullif(v_item->>'unit_cost','')::numeric;
        v_base:=CASE WHEN v_unit_cost IS NOT NULL THEN v_item->>'cost_basis' END;
        v_factor:=CASE WHEN v_base='conteudo' THEN v_pack.content ELSE 1 END;
        v_cost:=round(v_quantity*v_factor*v_unit_cost,2);
      ELSE
        SELECT * INTO v_line FROM public.gastro_beverage_lines WHERE project_id=p_project AND movement_id=v_original_id AND pack_id=(v_item->>'pack_id')::uuid;
        IF NOT FOUND THEN RAISE EXCEPTION 'A apresentação não integra a entrega original.'; END IF;
        SELECT coalesce(sum(l.quantity),0) INTO v_returned FROM public.gastro_beverage_lines l JOIN public.gastro_beverage_movements m
          ON (m.project_id,m.id)=(l.project_id,l.movement_id) WHERE m.project_id=p_project AND m.original_id=v_original_id AND l.pack_id=v_line.pack_id;
        IF v_returned+v_quantity>v_line.quantity THEN RAISE EXCEPTION 'O retorno supera o saldo da entrega original.'; END IF;
        v_pack.id:=v_line.pack_id; v_pack.content:=v_line.content; v_pack.unit:=v_line.unit;
        v_unit_cost:=v_line.unit_cost; v_base:=v_line.cost_basis;
        v_factor:=CASE WHEN v_base='conteudo' THEN v_line.content ELSE 1 END;
        -- Successive partial returns must reverse the exact rounded invoice total.
        v_cost:=round((v_line.quantity-v_returned)*v_factor*v_unit_cost,2)-round((v_line.quantity-v_returned-v_quantity)*v_factor*v_unit_cost,2);
      END IF;
      INSERT INTO public.gastro_beverage_lines(project_id,movement_id,pack_id,quantity,content,unit,unit_cost,cost_basis,cost_brl)
        VALUES(p_project,p_request,v_pack.id,v_quantity,v_pack.content,v_pack.unit,v_unit_cost,v_base,v_cost);
    END LOOP;
  ELSE RAISE EXCEPTION 'Operação desconhecida.';
  END CASE;
  RETURN p_request;
END $fn$;

-- The same dated rollup drives cards, chart, dashboard and PDF. Detailed
-- receipts are read separately, only for the destination the operator opens.
CREATE FUNCTION public.gastro_beverage_catalog(p_project uuid,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v_org uuid := public.gastro_assert_project(p_project); v_result jsonb;
BEGIN
  IF p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
  SELECT jsonb_build_object(
    'destinations',(SELECT coalesce(jsonb_agg(to_jsonb(d)),'[]') FROM (SELECT id,name,park_reference,responsible,archived,structure_id,commission_id FROM public.gastro_beverage_destinations WHERE project_id=p_project ORDER BY name,id LIMIT p_limit OFFSET p_offset)d),
    'products',(SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]') FROM (SELECT id,name,category,archived FROM public.gastro_beverage_products WHERE project_id=p_project ORDER BY name,id LIMIT p_limit OFFSET p_offset)b),
    'packs',(SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM (SELECT id,product_id,label,shipping_unit,content,unit,archived FROM public.gastro_beverage_packs WHERE project_id=p_project ORDER BY label,id LIMIT p_limit OFFSET p_offset)s),
    'commissions',(SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') FROM (SELECT id,nome AS name FROM public.commissions WHERE org_id=v_org AND is_active AND is_official AND NOT is_legacy ORDER BY nome,id LIMIT p_limit OFFSET p_offset)c),
    'structures',(SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM (SELECT a.id,a.name FROM public.map_entities a WHERE a.project_id=p_project AND NOT a.is_archived AND EXISTS
      (SELECT 1 FROM public.map_entities e WHERE e.project_id=p_project AND e.parent_entity_id=a.id AND e.classification='FOOD_POINT' AND NOT e.is_archived)
      ORDER BY a.name,a.id LIMIT p_limit OFFSET p_offset)s)
  ) INTO v_result;
  RETURN v_result;
END $fn$;

CREATE FUNCTION public.gastro_beverage_rollup(p_project uuid,p_from date,p_to date,p_offset int DEFAULT 0,p_limit int DEFAULT 250,p_as_of timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v_rows jsonb; v_as_of timestamptz:=coalesce(p_as_of,statement_timestamp());
BEGIN
  PERFORM public.gastro_assert_project(p_project);
  IF p_from>p_to OR p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Período ou página inválidos.'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO v_rows FROM (
    SELECT m.day,m.destination_id,d.name AS destination,p.id AS product_id,p.name AS product,p.category,k.shipping_unit,l.unit,
      sum(CASE WHEN m.direction='out' THEN l.quantity ELSE 0 END) AS out_packs,
      sum(CASE WHEN m.direction='return' THEN l.quantity ELSE 0 END) AS returned_packs,
      sum(CASE WHEN m.direction='out' THEN l.quantity*l.content ELSE 0 END) AS out_content,
      sum(CASE WHEN m.direction='return' THEN l.quantity*l.content ELSE 0 END) AS returned_content,
      sum(CASE WHEN m.direction='out' THEN l.cost_brl ELSE -l.cost_brl END) AS known_cost,
      count(*) FILTER(WHERE l.cost_brl IS NULL) AS missing_cost_lines
    FROM public.gastro_beverage_movements m JOIN public.gastro_beverage_operations o ON(o.project_id,o.id)=(m.project_id,m.id)
    JOIN public.gastro_beverage_destinations d ON(d.project_id,d.id)=(m.project_id,m.destination_id)
    JOIN public.gastro_beverage_lines l ON(l.project_id,l.movement_id)=(m.project_id,m.id)
    JOIN public.gastro_beverage_packs k ON(k.project_id,k.id)=(l.project_id,l.pack_id)
    JOIN public.gastro_beverage_products p ON(p.project_id,p.id)=(k.project_id,k.product_id)
    WHERE m.project_id=p_project AND (p_from IS NULL OR m.day>=p_from) AND (p_to IS NULL OR m.day<=p_to) AND o.recorded_at<=v_as_of
    GROUP BY m.day,m.destination_id,d.name,p.id,p.name,p.category,k.shipping_unit,l.unit
    ORDER BY m.day,m.destination_id,p.id,k.shipping_unit,l.unit LIMIT p_limit OFFSET p_offset
  )r;
  RETURN jsonb_build_object('rows',v_rows,'as_of',v_as_of);
END $fn$;

CREATE FUNCTION public.gastro_beverage_history(p_project uuid,p_destination uuid,p_from date,p_to date,p_offset int DEFAULT 0,p_limit int DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v_rows jsonb;
BEGIN
  PERFORM public.gastro_assert_project(p_project);
  IF p_from>p_to OR p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Período ou página inválidos.'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') INTO v_rows FROM (
    SELECT m.id,m.original_id,m.destination_id,d.name AS destination,m.direction,m.day,m.at_time,m.dispatcher,m.recipient,m.origin,m.invoice,o.actor_id,o.actor_name,o.recorded_at,
      (SELECT jsonb_agg(jsonb_build_object('pack_id',k.id,'product',p.name,'label',k.label,'shipping_unit',k.shipping_unit,'quantity',l.quantity,
          'content',l.content,'unit',l.unit,'unit_cost',l.unit_cost,'cost_basis',l.cost_basis,'cost_brl',l.cost_brl,
          'remaining',CASE WHEN m.direction='out' THEN l.quantity-coalesce((SELECT sum(rl.quantity) FROM public.gastro_beverage_movements rm
            JOIN public.gastro_beverage_lines rl ON (rl.project_id,rl.movement_id)=(rm.project_id,rm.id)
            WHERE rm.project_id=m.project_id AND rm.original_id=m.id AND rl.pack_id=l.pack_id),0) END) ORDER BY p.name,k.label,k.id)
        FROM public.gastro_beverage_lines l JOIN public.gastro_beverage_packs k ON(k.project_id,k.id)=(l.project_id,l.pack_id)
        JOIN public.gastro_beverage_products p ON(p.project_id,p.id)=(k.project_id,k.product_id) WHERE(l.project_id,l.movement_id)=(m.project_id,m.id)) AS lines
    FROM public.gastro_beverage_movements m JOIN public.gastro_beverage_operations o ON (o.project_id,o.id)=(m.project_id,m.id)
    JOIN public.gastro_beverage_destinations d ON (d.project_id,d.id)=(m.project_id,m.destination_id)
    WHERE m.project_id=p_project AND m.destination_id=p_destination AND (p_from IS NULL OR m.day>=p_from) AND (p_to IS NULL OR m.day<=p_to)
    ORDER BY m.day DESC,m.at_time DESC,o.recorded_at DESC,m.id LIMIT p_limit OFFSET p_offset
  )s;
  RETURN v_rows;
END $fn$;
REVOKE ALL ON FUNCTION public.gastro_beverage_save(uuid,uuid,text,jsonb),
  public.gastro_beverage_catalog(uuid,int,int),public.gastro_beverage_rollup(uuid,date,date,int,int,timestamptz),
  public.gastro_beverage_history(uuid,uuid,date,date,int,int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gastro_beverage_save(uuid,uuid,text,jsonb),
  public.gastro_beverage_catalog(uuid,int,int),public.gastro_beverage_rollup(uuid,date,date,int,int,timestamptz),
  public.gastro_beverage_history(uuid,uuid,date,date,int,int) TO authenticated;
COMMIT;
