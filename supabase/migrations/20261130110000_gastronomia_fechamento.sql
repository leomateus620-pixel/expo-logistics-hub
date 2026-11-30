BEGIN;

-- Request headers are also the append-only journal. Source names and authenticated
-- operators are frozen here so a reissued statement can identify the original parties.
CREATE TABLE public.gastro_fin_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.gastro_projects(project_id),
  request_id uuid NOT NULL,
  request_hash text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('forecast','issue','return','receipt','allocate','energy','tariff','review','close','reopen','pay','reverse')),
  day date NOT NULL,
  consumption_day date,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL,
  actor_name text NOT NULL,
  commission_id uuid REFERENCES public.commissions(id),
  person_id uuid REFERENCES public.commission_people(id),
  lot_id uuid REFERENCES public.commercial_lots(id),
  operator_id uuid REFERENCES public.commercial_exhibitors(id),
  point_name text, structure_name text, operator_name text,
  responsible text, note text, shift text CHECK (shift IN ('almoco','janta')),
  source_id uuid,
  UNIQUE(project_id,id),
  UNIQUE(project_id,actor_id,request_id),
  FOREIGN KEY(project_id,source_id) REFERENCES public.gastro_fin_events(project_id,id)
);
CREATE INDEX gastro_fin_day ON public.gastro_fin_events(project_id,day,id);
CREATE INDEX gastro_fin_point ON public.gastro_fin_events(project_id,lot_id,day);
CREATE INDEX gastro_fin_commission ON public.gastro_fin_events(project_id,commission_id,day);
CREATE INDEX gastro_fin_source ON public.gastro_fin_events(project_id,source_id);
CREATE UNIQUE INDEX gastro_fin_single_replacement ON public.gastro_fin_events(source_id) WHERE kind IN ('energy','reverse');

CREATE TABLE public.gastro_fin_items (
  project_id uuid NOT NULL,
  event_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('refeicao','agua','chope','lanche')),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
  fair_cents bigint CHECK (fair_cents BETWEEN 0 AND 10000000),
  participant_cents bigint CHECK (participant_cents BETWEEN 0 AND 10000000),
  issue_id uuid,
  nominal jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY(event_id,category),
  FOREIGN KEY(project_id,event_id) REFERENCES public.gastro_fin_events(project_id,id),
  FOREIGN KEY(project_id,issue_id) REFERENCES public.gastro_fin_events(project_id,id)
);
CREATE INDEX gastro_fin_origin ON public.gastro_fin_items(project_id,issue_id,category);

CREATE TABLE public.gastro_fin_tariffs (
  project_id uuid NOT NULL, event_id uuid NOT NULL, valid_from date NOT NULL,
  category text NOT NULL CHECK(category IN ('refeicao','agua','chope','lanche','energia')),
  fair_rate numeric(12,5) NOT NULL CHECK(fair_rate>=0 AND fair_rate<=100000 AND (category='energia' OR fair_rate=round(fair_rate,2))),
  participant_rate numeric(10,2) NOT NULL DEFAULT 0 CHECK(participant_rate BETWEEN 0 AND 100000),
  PRIMARY KEY(project_id,category,valid_from),
  FOREIGN KEY(project_id,event_id) REFERENCES public.gastro_fin_events(project_id,id)
);

CREATE TABLE public.gastro_fin_energy (
  project_id uuid NOT NULL, event_id uuid PRIMARY KEY,
  starts_on date NOT NULL, ends_on date NOT NULL CHECK(ends_on>=starts_on),
  meter text, amperes numeric(12,3) CHECK(amperes>=0), connection text,
  initial_kwh numeric(15,4) CHECK(initial_kwh>=0), final_kwh numeric(15,4) CHECK(final_kwh>=0),
  initial_reader text, final_reader text,
  mode text NOT NULL CHECK(mode IN ('measured','informed','exempt')),
  verification text NOT NULL CHECK(verification IN ('pending','approved')),
  kwh numeric(15,4) CHECK(kwh>=0),
  rate numeric(12,5) CHECK(rate>=0), calculated_cents bigint CHECK(calculated_cents>=0),
  charged_cents bigint CHECK(charged_cents>=0),
  CHECK(final_kwh IS NULL OR initial_kwh IS NULL OR final_kwh>=initial_kwh),
  CHECK(verification='pending' OR charged_cents IS NOT NULL),
  FOREIGN KEY(project_id,event_id) REFERENCES public.gastro_fin_events(project_id,id)
);

CREATE TABLE public.gastro_fin_statements (
  project_id uuid NOT NULL, event_id uuid PRIMARY KEY, lot_id uuid NOT NULL, operator_id uuid NOT NULL,
  day date NOT NULL, version integer NOT NULL CHECK(version>0), state text NOT NULL CHECK(state IN ('review','close','reopen','pay')),
  statement jsonb NOT NULL, paid_on date, reference text,
  UNIQUE(project_id,lot_id,operator_id,day,version),
  FOREIGN KEY(project_id,event_id) REFERENCES public.gastro_fin_events(project_id,id)
);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['gastro_fin_events','gastro_fin_items','gastro_fin_energy','gastro_fin_tariffs','gastro_fin_statements'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
    EXECUTE format('CREATE POLICY gastro_read ON public.%I FOR SELECT TO authenticated USING (project_id IN (SELECT public.gastro_accessible_projects()))',t);
  END LOOP;
END $$;

-- All consumers, including the statement snapshot, use identical immutable sources.
CREATE VIEW public.gastro_fin_journal WITH (security_invoker=true) AS
SELECT e.id,e.project_id,e.kind,e.day,e.consumption_day,e.recorded_at,e.actor_id,e.actor_name,e.commission_id,e.person_id,
 e.lot_id,e.operator_id,e.point_name,e.structure_name,e.operator_name,e.responsible,e.note,e.shift,e.source_id,
 EXISTS(SELECT 1 FROM public.gastro_fin_events r WHERE r.project_id=e.project_id AND r.source_id=e.id AND r.kind IN ('energy','reverse')) AS superseded,
 coalesce((SELECT jsonb_agg((to_jsonb(i)-'project_id'-'event_id') ORDER BY i.category)
           FROM public.gastro_fin_items i WHERE i.event_id=e.id),'[]'::jsonb) AS items,
 to_jsonb(k)-'project_id'-'event_id' AS energy
FROM public.gastro_fin_events e LEFT JOIN public.gastro_fin_energy k ON k.event_id=e.id;
REVOKE ALL ON public.gastro_fin_journal FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.gastro_fin_journal TO authenticated;

CREATE FUNCTION public.gastro_fin_detail(p_project uuid,p_lot uuid,p_operator uuid,p_from date,p_to date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH j AS MATERIALIZED (SELECT * FROM public.gastro_fin_journal WHERE project_id=p_project AND lot_id=p_lot AND operator_id=p_operator AND day BETWEEN p_from AND p_to),
 credits AS (
   SELECT sum((item->>'quantity')::bigint*(item->>'fair_cents')::bigint) AS cents
   FROM j CROSS JOIN LATERAL jsonb_array_elements(items) item WHERE kind='receipt' AND NOT superseded
 ), energy AS (
   SELECT sum((energy->>'charged_cents')::bigint) AS cents,
     count(*) FILTER(WHERE energy->>'verification'='approved')>0 AND count(*) FILTER(WHERE energy->>'verification'='pending')=0 AS ready
   FROM j WHERE kind='energy' AND NOT superseded
 )
 SELECT jsonb_build_object('credit',coalesce(credits.cents,0),'charged',coalesce(energy.cents,0),
   'energy_ready',energy.ready,'balance',coalesce(credits.cents,0)-coalesce(energy.cents,0),
   'events',coalesce((SELECT jsonb_agg(to_jsonb(j)-'project_id' ORDER BY recorded_at,id) FROM j WHERE kind IN ('energy','receipt','allocate','reverse')),'[]'::jsonb))
 FROM credits,energy;
$$;

CREATE FUNCTION public.gastro_fin_save(p_project uuid,p_request uuid,p_body jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_org uuid; v_proj public.gastro_projects; v_id uuid; v_actor uuid:=auth.uid(); v_actor_name text;
 v_kind text:=p_body->>'kind'; v_day date:=(p_body->>'day')::date; v_consume date:=(p_body->>'consumption_day')::date;
 v_unit uuid:=(p_body->>'commission_id')::uuid; v_person uuid:=(p_body->>'person_id')::uuid;
 v_lot uuid:=(p_body->>'lot_id')::uuid; v_operator uuid; v_contact text:=nullif(btrim(p_body->>'responsible'),'');
 v_point text; v_structure text; v_company text; v_note text:=nullif(btrim(p_body->>'note'),'');
 v_source uuid:=(p_body->>'source_id')::uuid; v_src public.gastro_fin_events; v_existing public.gastro_fin_events;
 v_hash text:=md5(p_body::text); it jsonb; cat text; qty integer; orig uuid; used bigint; max_qty integer;
 tr public.gastro_fin_tariffs; v_fair bigint; v_part bigint; v_nominal jsonb; rec record;
 k jsonb:=p_body->'energy'; k_start date; k_end date; k_mode text; k_status text; k_initial numeric; k_final numeric; k_qty numeric;
 k_rate numeric; k_calc bigint; k_charge bigint; last_state public.gastro_fin_statements; snap jsonb;
BEGIN
 v_org:=public.gastro_assert_project(p_project);
 SELECT * INTO STRICT v_proj FROM public.gastro_projects WHERE project_id=p_project;
 IF v_actor IS NULL OR p_request IS NULL OR p_body IS NULL THEN RAISE EXCEPTION 'Sessão ou chave de envio ausente.'; END IF;
 -- A fair has few writers. Serializing short writes per project protects every allocation,
 -- replacement and close in one lock order, including simultaneous writes from two devices.
 PERFORM pg_advisory_xact_lock(hashtextextended('gastro-fin:'||p_project::text,0));
 SELECT * INTO v_existing FROM public.gastro_fin_events WHERE project_id=p_project AND actor_id=v_actor AND request_id=p_request;
 IF FOUND THEN
   IF v_existing.request_hash IS DISTINCT FROM v_hash THEN RAISE EXCEPTION 'A chave de envio já corresponde a outro lançamento.'; END IF;
   RETURN v_existing.id;
 END IF;
 IF v_day IS NULL OR extract(year FROM v_day)<>v_proj.edition OR (v_consume IS NOT NULL AND extract(year FROM v_consume)<>v_proj.edition)
   OR (v_kind NOT IN ('tariff','forecast') AND (v_proj.starts_on IS NULL OR v_proj.ends_on IS NULL OR v_day NOT BETWEEN v_proj.starts_on AND v_proj.ends_on))
   OR (v_consume IS NOT NULL AND v_consume NOT BETWEEN v_proj.starts_on AND v_proj.ends_on)
 THEN RAISE EXCEPTION 'Confira o calendário e o dia operacional da edição.'; END IF;
 SELECT coalesce(nullif(full_name,''),v_actor::text) INTO v_actor_name FROM public.profiles WHERE user_id=v_actor;
 IF v_source IS NOT NULL THEN
   SELECT * INTO STRICT v_src FROM public.gastro_fin_events WHERE project_id=p_project AND id=v_source;
 END IF;
 IF v_kind IN ('return','allocate','reverse') THEN
   IF v_source IS NULL OR (v_kind='return' AND v_src.kind<>'issue') OR (v_kind='allocate' AND v_src.kind<>'receipt')
    OR (v_kind='reverse' AND v_src.kind NOT IN ('receipt','issue','forecast','return','allocate','energy'))
    OR EXISTS(SELECT FROM public.gastro_fin_events WHERE project_id=p_project AND source_id=v_source AND kind IN ('reverse','energy'))
   THEN RAISE EXCEPTION 'Lote de origem inválido ou já substituído.'; END IF;
   v_day:=v_src.day; v_unit:=v_src.commission_id; v_lot:=v_src.lot_id;
   IF v_kind='reverse' AND (v_note IS NULL OR EXISTS(
     SELECT FROM public.gastro_fin_items i JOIN public.gastro_fin_journal j ON j.id=i.event_id
     WHERE (i.issue_id=v_source OR j.source_id=v_source) AND NOT j.superseded))
   THEN RAISE EXCEPTION 'Informe o motivo e reverta primeiro as devoluções ou conciliações vinculadas.'; END IF;
 ELSIF v_source IS NOT NULL AND v_kind<>'energy' THEN RAISE EXCEPTION 'Origem incompatível.'; END IF;
 IF v_kind IN ('forecast','issue','return') THEN
   IF NOT EXISTS(SELECT FROM public.commissions WHERE id=v_unit AND org_id=v_org AND is_official AND is_active)
   THEN RAISE EXCEPTION 'Selecione uma unidade institucional ativa.'; END IF;
   IF v_person IS NOT NULL THEN
     SELECT p.display_name INTO STRICT v_contact FROM public.commission_responsibles r JOIN public.commission_people p ON p.id=r.person_id
     WHERE r.commission_id=v_unit AND r.org_id=v_org AND r.active AND p.id=v_person AND p.org_id=v_org LIMIT 1;
   END IF;
 ELSIF v_kind<>'reverse' AND v_unit IS NOT NULL THEN RAISE EXCEPTION 'Comissão incompatível com esta operação.'; END IF;
 IF v_person IS NOT NULL AND v_kind NOT IN ('issue','return','forecast') THEN RAISE EXCEPTION 'Integrante incompatível.'; END IF;
 IF v_kind IN ('issue','return','receipt') AND v_contact IS NULL THEN RAISE EXCEPTION 'Informe quem entregou ou recebeu os vales.'; END IF;
 IF v_kind IN ('receipt','allocate','energy','review','close','reopen','pay') OR (v_kind='reverse' AND v_lot IS NOT NULL) THEN
   IF v_kind IN ('allocate','reverse') THEN
     v_operator:=v_src.operator_id;v_company:=v_src.operator_name;v_point:=v_src.point_name;v_structure:=v_src.structure_name;
   ELSIF v_kind IN ('review','close','reopen','pay') AND p_body->>'operator_id' IS NOT NULL THEN
     SELECT operator_id,operator_name,point_name,structure_name INTO v_operator,v_company,v_point,v_structure FROM public.gastro_fin_events
     WHERE project_id=p_project AND lot_id=v_lot AND day=v_day AND operator_id=(p_body->>'operator_id')::uuid ORDER BY recorded_at DESC LIMIT 1;
   ELSE
     SELECT operator_id,operator_name,point_name,structure_name INTO v_operator,v_company,v_point,v_structure
       FROM public.gastro_point_operator(p_project,v_lot,coalesce(v_consume,CASE WHEN v_kind='energy' THEN (k->>'ends_on')::date END,v_day));
   END IF;
   IF v_operator IS NULL OR ((p_body->>'operator_id') IS NOT NULL AND (p_body->>'operator_id')::uuid<>v_operator)
   THEN RAISE EXCEPTION 'Confira o vínculo do operador neste ponto e período.'; END IF;
   SELECT * INTO last_state FROM public.gastro_fin_statements WHERE project_id=p_project AND lot_id=v_lot AND operator_id=v_operator AND day=v_day ORDER BY version DESC LIMIT 1;
   IF v_kind NOT IN ('allocate','reopen','pay','close') AND (last_state.state IN ('close','pay','review')) THEN RAISE EXCEPTION 'Reabra a conferência antes de alterar o ponto.'; END IF;
 ELSIF v_lot IS NOT NULL THEN RAISE EXCEPTION 'Ponto incompatível.'; END IF;
 INSERT INTO public.gastro_fin_events(project_id,request_id,request_hash,kind,day,consumption_day,actor_id,actor_name,commission_id,person_id,
 lot_id,operator_id,point_name,structure_name,operator_name,responsible,note,shift,source_id)
 VALUES(p_project,p_request,v_hash,v_kind,v_day,v_consume,v_actor,coalesce(v_actor_name,v_actor::text),v_unit,v_person,
 v_lot,v_operator,v_point,v_structure,v_company,v_contact,v_note,nullif(p_body->>'shift',''),v_source) RETURNING id INTO v_id;
 IF v_kind IN ('forecast','issue','return','receipt','allocate') THEN
   IF jsonb_typeof(p_body->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_body->'items') NOT BETWEEN 1 AND 4
   THEN RAISE EXCEPTION 'Informe um ou mais tipos de vale.'; END IF;
   FOR it IN SELECT value FROM jsonb_array_elements(p_body->'items') LOOP
     cat:=it->>'category'; qty:=(it->>'quantity')::integer; orig:=(it->>'issue_id')::uuid;
     IF v_kind='return' THEN orig:=v_source; END IF;
     IF v_kind='allocate' AND orig IS NULL THEN RAISE EXCEPTION 'Selecione a entrega de origem.'; END IF;
     IF orig IS NOT NULL THEN
       IF v_kind NOT IN ('return','receipt','allocate') THEN RAISE EXCEPTION 'Tipo incompatível com lote de origem.'; END IF;
       SELECT i.quantity INTO max_qty FROM public.gastro_fin_items i JOIN public.gastro_fin_journal j ON j.id=i.event_id
         WHERE j.project_id=p_project AND j.id=orig AND j.kind='issue' AND NOT j.superseded AND i.category=cat
           AND (j.day=coalesce(v_consume,v_src.consumption_day) OR (coalesce(v_consume,v_src.consumption_day) IS NULL AND j.day<=v_day));
       SELECT coalesce(sum(i.quantity),0) INTO used FROM public.gastro_fin_items i JOIN public.gastro_fin_journal j ON j.id=i.event_id
         WHERE i.project_id=p_project AND i.issue_id=orig AND i.category=cat AND NOT j.superseded;
       IF max_qty IS NULL OR qty>max_qty-used THEN RAISE EXCEPTION 'Saldo insuficiente na entrega de %.',cat; END IF;
     END IF;
     IF v_kind='allocate' THEN
       SELECT quantity INTO max_qty FROM public.gastro_fin_items WHERE event_id=v_source AND category=cat AND issue_id IS NULL;
       SELECT coalesce(sum(i.quantity),0) INTO used FROM public.gastro_fin_items i JOIN public.gastro_fin_journal j ON j.id=i.event_id
         WHERE j.project_id=p_project AND j.source_id=v_source AND j.kind='allocate' AND i.category=cat AND NOT j.superseded;
       IF max_qty IS NULL OR qty>max_qty-used THEN RAISE EXCEPTION 'Quantidade excede o recebimento ainda sem origem.'; END IF;
     END IF;
     SELECT * INTO tr FROM public.gastro_fin_tariffs WHERE project_id=p_project AND category=cat AND valid_from<=coalesce(v_consume,v_day) ORDER BY valid_from DESC LIMIT 1;
     v_fair:=round(tr.fair_rate*100);v_part:=round(tr.participant_rate*100);
     IF v_kind='receipt' AND v_fair IS NULL THEN RAISE EXCEPTION 'Configure o valor ressarcível de % para o dia.',cat; END IF;
     v_nominal:=coalesce(it->'nominal','{}'::jsonb);
     IF v_nominal<>'{}'::jsonb THEN
       IF v_kind<>'issue' OR jsonb_typeof(v_nominal)<>'object' THEN RAISE EXCEPTION 'Detalhamento nominal inválido.'; END IF;
       used:=0;
       FOR rec IN SELECT * FROM jsonb_each_text(v_nominal) LOOP
         IF rec.value::integer<1 OR NOT EXISTS(SELECT FROM public.commission_responsibles WHERE org_id=v_org AND commission_id=v_unit AND person_id=rec.key::uuid AND active)
         THEN RAISE EXCEPTION 'Integrante ou quantidade nominal inválida.'; END IF; used:=used+rec.value::integer;
       END LOOP;
       IF used<>qty THEN RAISE EXCEPTION 'A distribuição nominal deve compor a quantidade entregue.'; END IF;
     END IF;
     INSERT INTO public.gastro_fin_items VALUES(p_project,v_id,cat,qty,v_fair,v_part,orig,v_nominal);
   END LOOP;
 ELSIF v_kind='tariff' THEN
   INSERT INTO public.gastro_fin_tariffs VALUES(p_project,v_id,v_day,p_body->>'category',(p_body->>'fair_rate')::numeric,coalesce((p_body->>'participant_rate')::numeric,0));
 ELSIF v_kind='energy' THEN
   k_start:=(k->>'starts_on')::date; k_end:=(k->>'ends_on')::date; k_mode:=k->>'mode';k_status:=k->>'verification';
   k_initial:=(k->>'initial_kwh')::numeric; k_final:=(k->>'final_kwh')::numeric;
   IF k_start NOT BETWEEN v_proj.starts_on AND v_proj.ends_on OR k_end NOT BETWEEN v_proj.starts_on AND v_proj.ends_on
    OR v_day<k_end OR NOT EXISTS(SELECT FROM public.gastro_point_operator(p_project,v_lot,k_start) WHERE operator_id=v_operator)
    OR NOT EXISTS(SELECT FROM public.gastro_point_operator(p_project,v_lot,k_end) WHERE operator_id=v_operator)
   THEN RAISE EXCEPTION 'Confira as datas e a transição do operador no período de consumo.'; END IF;
   IF v_source IS NOT NULL AND (v_src.kind<>'energy' OR v_src.lot_id<>v_lot OR v_src.operator_id<>v_operator OR (v_src.day<>v_day AND EXISTS(SELECT FROM public.gastro_fin_energy WHERE event_id=v_source AND verification='approved')))
   THEN RAISE EXCEPTION 'A leitura original pertence a outro ponto, operador ou contabilização.'; END IF;
   IF EXISTS(SELECT FROM public.gastro_fin_journal j WHERE j.project_id=p_project AND j.lot_id=v_lot AND j.kind='energy'
      AND NOT j.superseded AND j.id<>v_id AND (j.energy->>'starts_on')::date<=k_end AND (j.energy->>'ends_on')::date>=k_start)
   THEN RAISE EXCEPTION 'Já existe leitura neste intervalo. Revise a leitura existente.'; END IF;
   IF k_mode='measured' THEN
     k_qty:=k_final-k_initial;
     IF (k_initial IS NOT NULL AND nullif(btrim(k->>'initial_reader'),'') IS NULL) OR
        (k_final IS NOT NULL AND nullif(btrim(k->>'final_reader'),'') IS NULL) THEN RAISE EXCEPTION 'Identifique a pessoa responsável pela leitura.'; END IF;
   ELSE k_qty:=(k->>'kwh')::numeric; END IF;
   SELECT fair_rate INTO k_rate FROM public.gastro_fin_tariffs WHERE project_id=p_project AND category='energia' AND valid_from<=k_end ORDER BY valid_from DESC LIMIT 1;
   k_calc:=round(k_rate*k_qty*100);
   IF k_status='approved' THEN
     IF k_mode='exempt' THEN k_charge:=0;
     ELSE k_charge:=coalesce((k->>'approved_cents')::bigint,k_calc);
       IF k_calc IS NULL THEN RAISE EXCEPTION 'Informe consumo e tarifa antes de aprovar a cobrança.'; END IF;
     END IF;
     IF (k_mode='exempt' OR k_charge IS DISTINCT FROM k_calc) AND v_note IS NULL THEN RAISE EXCEPTION 'Informe o motivo da isenção ou do ajuste.'; END IF;
   END IF;
   INSERT INTO public.gastro_fin_energy VALUES(p_project,v_id,k_start,k_end,k->>'meter',(k->>'amperes')::numeric,k->>'connection',
      k_initial,k_final,k->>'initial_reader',k->>'final_reader',k_mode,k_status,k_qty,k_rate,k_calc,k_charge);
 ELSIF v_kind IN ('review','close','reopen','pay') THEN
   IF (p_body->>'expected_version')::integer IS DISTINCT FROM coalesce(last_state.version,0) THEN RAISE EXCEPTION 'Outra pessoa atualizou o acerto. Recarregue a ficha.'; END IF;
   IF (v_kind='review' AND coalesce(last_state.state,'reopen')<>'reopen') OR (v_kind='close' AND last_state.state IS DISTINCT FROM 'review')
    OR (v_kind='reopen' AND (last_state.state IS NULL OR last_state.state NOT IN ('close','review') OR v_note IS NULL))
    OR (v_kind='pay' AND (last_state.state IS DISTINCT FROM 'close' OR nullif(btrim(p_body->>'reference'),'') IS NULL OR (p_body->>'paid_on')::date IS NULL))
   THEN RAISE EXCEPTION 'Etapa, motivo ou referência de liquidação inválida.'; END IF;
   snap:=public.gastro_fin_detail(p_project,v_lot,v_operator,v_day,v_day);
   IF v_kind IN ('review','close') AND NOT (snap->>'energy_ready')::boolean THEN RAISE EXCEPTION 'Aguardando apuração de energia.'; END IF;
   INSERT INTO public.gastro_fin_statements VALUES(p_project,v_id,v_lot,v_operator,v_day,coalesce(last_state.version,0)+1,v_kind,
     snap||jsonb_build_object('point_name',v_point,'operator_name',v_company,'structure_name',v_structure,'actor',coalesce(v_actor_name,v_actor::text),'day',v_day),
     (p_body->>'paid_on')::date,p_body->>'reference');
 END IF;
 RETURN v_id;
END $$;

CREATE FUNCTION public.gastro_finance_report(p_project uuid,p_from date,p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid;
BEGIN
 org:=public.gastro_assert_project(p_project);
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>366 THEN RAISE EXCEPTION 'Período de consulta inválido.'; END IF;
 RETURN jsonb_build_object(
  'commissions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.nome,'type',c.unit_type,'people',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'role',r.relationship_role) ORDER BY r.is_primary DESC,p.display_name)
      FROM public.commission_responsibles r JOIN public.commission_people p ON p.id=r.person_id AND p.org_id=org
      WHERE r.org_id=org AND r.commission_id=c.id AND r.active),'[]'::jsonb)) ORDER BY c.display_order,c.nome)
    FROM public.commissions c WHERE c.org_id=org AND c.is_active AND c.is_official),'[]'::jsonb),
  'points',coalesce((SELECT jsonb_agg(detail ORDER BY detail->>'structure_name',detail->>'point_name') FROM (
    SELECT public.gastro_fin_detail(p_project,lot_id,operator_id,p_from,p_to) - 'events' ||
      jsonb_build_object('lot_id',lot_id,'operator_id',operator_id,'point_name',point_name,'structure_name',structure_name,'operator_name',operator_name) detail
    FROM (SELECT DISTINCT ON (lot_id,operator_id) lot_id,operator_id,point_name,structure_name,operator_name
      FROM public.gastro_fin_events WHERE project_id=p_project AND day BETWEEN p_from AND p_to AND lot_id IS NOT NULL
      ORDER BY lot_id,operator_id,recorded_at DESC,id) s) p),'[]'::jsonb),
  'tariffs',coalesce((SELECT jsonb_agg(to_jsonb(t)-'project_id' ORDER BY valid_from DESC) FROM public.gastro_fin_tariffs t WHERE project_id=p_project),'[]'::jsonb),
  'versions',coalesce((SELECT jsonb_agg((to_jsonb(s)-'project_id'-'statement')||jsonb_build_object('actor',e.actor_name,'note',e.note,'recorded_at',e.recorded_at)
    ORDER BY e.recorded_at DESC,s.version DESC) FROM public.gastro_fin_statements s JOIN public.gastro_fin_events e ON e.id=s.event_id
    WHERE s.project_id=p_project AND s.day BETWEEN p_from AND p_to),'[]'::jsonb),
  'events',coalesce((SELECT jsonb_agg(to_jsonb(j)-'project_id' ORDER BY j.day,j.recorded_at,j.id) FROM public.gastro_fin_journal j
   WHERE j.project_id=p_project AND (j.day BETWEEN p_from AND p_to OR EXISTS (
     SELECT FROM public.gastro_fin_items i JOIN public.gastro_fin_events origin ON origin.id=i.issue_id AND origin.project_id=i.project_id
     WHERE i.event_id=j.id AND origin.day BETWEEN p_from AND p_to))),'[]'::jsonb));
END $$;

-- Changing responsibility cannot move an existing bill or receipt to another operator.
-- A transition during the fair needs the outgoing meter reading (or explicit exemption).
CREATE FUNCTION gastro_private.guard_fin_responsibility() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_operator uuid; cutoff date; start_fair date; end_fair date;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('gastro-fin:'||NEW.project_id::text,0));
 SELECT starts_on,ends_on INTO start_fair,end_fair FROM public.gastro_projects WHERE project_id=NEW.project_id;
 IF TG_OP='UPDATE' THEN
   IF NEW.ends_on IS NOT DISTINCT FROM OLD.ends_on OR NEW.ends_on IS NULL THEN RETURN NEW; END IF;
   cutoff:=NEW.ends_on;old_operator:=OLD.supplier_id;
   IF EXISTS(SELECT FROM public.gastro_fin_journal j WHERE j.project_id=NEW.project_id AND j.lot_id=NEW.lot_id
    AND j.operator_id=old_operator AND NOT j.superseded AND j.kind IN ('energy','receipt') AND
    coalesce((j.energy->>'ends_on')::date,j.consumption_day,j.day)>cutoff)
   THEN RAISE EXCEPTION 'Há movimentos do operador após a data de encerramento.'; END IF;
 ELSE
   cutoff:=NEW.starts_on-1;
   SELECT operator_id INTO old_operator FROM public.gastro_point_operator(NEW.project_id,NEW.lot_id,cutoff);
   IF old_operator IS NULL OR old_operator=NEW.supplier_id THEN RETURN NEW; END IF;
   IF EXISTS(SELECT FROM public.gastro_fin_journal j WHERE j.project_id=NEW.project_id AND j.lot_id=NEW.lot_id
      AND j.operator_id<>NEW.supplier_id AND NOT j.superseded AND j.kind IN ('energy','receipt')
      AND coalesce((j.energy->>'ends_on')::date,j.consumption_day,j.day) BETWEEN NEW.starts_on AND coalesce(NEW.ends_on,'infinity'::date))
   THEN RAISE EXCEPTION 'O novo período conflita com movimentos existentes.'; END IF;
 END IF;
 IF cutoff BETWEEN start_fair AND end_fair AND NOT EXISTS(
   SELECT FROM public.gastro_fin_journal j WHERE j.project_id=NEW.project_id AND j.lot_id=NEW.lot_id AND j.operator_id=old_operator
   AND j.kind='energy' AND NOT j.superseded AND (j.energy->>'ends_on')::date=cutoff AND j.energy->>'verification'='approved')
 THEN RAISE EXCEPTION 'Conclua a leitura de transição ou isenção até % antes de trocar o operador.',cutoff; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gastro_fin_responsibility BEFORE INSERT OR UPDATE OF ends_on ON public.gastro_operator_links
 FOR EACH ROW EXECUTE FUNCTION gastro_private.guard_fin_responsibility();
REVOKE ALL ON FUNCTION gastro_private.guard_fin_responsibility() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION gastro_private.open_transition_reading() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous_record record; config public.gastro_projects;
BEGIN
 SELECT * INTO config FROM public.gastro_projects WHERE project_id=NEW.project_id;
 IF config.starts_on IS NULL OR NEW.starts_on NOT BETWEEN config.starts_on AND config.ends_on THEN RETURN NEW; END IF;
 SELECT j.operator_id,j.energy INTO previous_record FROM public.gastro_fin_journal j
 WHERE j.project_id=NEW.project_id AND j.lot_id=NEW.lot_id AND j.kind='energy' AND NOT j.superseded
 AND j.operator_id<>NEW.supplier_id AND (j.energy->>'ends_on')::date=NEW.starts_on-1 AND j.energy->>'verification'='approved'
 ORDER BY j.recorded_at DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NEW; END IF;
 PERFORM public.gastro_fin_save(NEW.project_id,gen_random_uuid(),jsonb_build_object('kind','energy','day',NEW.starts_on,
 'lot_id',NEW.lot_id,'operator_id',NEW.supplier_id,'note','Abertura pela mudança de operador',
 'energy',jsonb_build_object('starts_on',NEW.starts_on,'ends_on',NEW.starts_on,'mode','measured','verification','pending',
   'meter',previous_record.energy->>'meter','initial_kwh',previous_record.energy->'final_kwh',
   'initial_reader',previous_record.energy->>'final_reader','connection',previous_record.energy->>'connection')));
 RETURN NEW;
END $$;
CREATE TRIGGER gastro_fin_transition AFTER INSERT ON public.gastro_operator_links
 FOR EACH ROW EXECUTE FUNCTION gastro_private.open_transition_reading();
REVOKE ALL ON FUNCTION gastro_private.open_transition_reading() FROM PUBLIC,anon,authenticated;

REVOKE ALL ON FUNCTION public.gastro_fin_detail(uuid,uuid,uuid,date,date), public.gastro_finance_report(uuid,date,date),public.gastro_fin_save(uuid,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_fin_detail(uuid,uuid,uuid,date,date), public.gastro_finance_report(uuid,date,date),public.gastro_fin_save(uuid,uuid,jsonb) TO authenticated;
COMMIT;
