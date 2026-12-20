BEGIN;

-- Retificação da 0057. Preservar as operações, os anexos e a trilha original.
DO $retifica$
DECLARE
  project constant uuid := '0538d132-34dd-4347-a33c-526edac7339c';
  emater constant uuid := 'e02f21cc-345d-4882-8dd2-a916b937ab64';
  campus constant uuid := '504ef1ab-017b-4ec5-939a-68007c8597c9';
  unijui constant uuid := '0fe4d599-fd7b-47af-95b7-1254cf675fae';
  aenorgs constant uuid := '805b6580-d024-4e61-b6cd-d24f3a987bbd';
  setrem constant uuid := '454792cf-b668-4fb2-9b57-0324ce60f2af';
  s25 constant uuid := 'a6ec0be5-593e-406f-a2ef-0fda8c3448f2';
  s28 constant uuid := '226574ba-b528-41b2-b2f0-3569d4ea1d15';
  prev constant text := 'Cessão de espaço na Expo Rural 2028';
  purpose_text constant text := 'Cessão de espaço na Exporural 2028';
  campus_name constant text := 'UNIJUI CAMPUS SANTA ROSA';
  retained constant text[] := ARRAY['Q-S-26','Q-V-01','Q-V-02','Q-V-03','Q-V-04','Q-V-05'];
  revision constant text := '20261220001500';
  prices constant jsonb := '{"renewal":6300,"second":6930,"defaultRenewal":6300,"defaultSecond":6930}';
  org uuid;
  op uuid;
  done boolean;
  guard_def text;
  snapshot jsonb;
  original jsonb;
  item record;
BEGIN
  SELECT org_id INTO STRICT org FROM public.map_projects WHERE id=project AND NOT is_archived;
  FOREACH op IN ARRAY ARRAY[unijui,setrem,aenorgs,emater] LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(op::text,0));
  END LOOP;
  PERFORM 1 FROM public.commercial_space_cessions WHERE id IN (unijui,setrem,aenorgs,emater) ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.commercial_lots WHERE id IN (s25,s28) ORDER BY id FOR UPDATE;
  SELECT cession_id=emater,cession_original_pricing INTO STRICT done,original FROM public.commercial_lots WHERE id=s25;

  IF done IS NULL OR NOT (original @> prices)
    OR NOT EXISTS (SELECT FROM public.commercial_exhibitors WHERE id=campus AND org_id=org AND trade_name=campus_name)
    OR NOT EXISTS (SELECT FROM public.commercial_lots WHERE id='a39b8f10-a566-484b-a563-7dc66a2b2429'
      AND public_identifier='Q-S-26' AND cession_id=emater)
    OR NOT EXISTS (SELECT FROM public.map_activity_logs WHERE project_id=project AND lot_id=s25
      AND action='SPACE_CESSION_TRANSFERRED' AND after_state->>'transfer_key'='20261219233000:Q-S-25:EMATER-UNIJUI')
  THEN RAISE EXCEPTION 'Origem de S25, S26, preços ou cadastro da UNIJUÍ divergente'; END IF;

  FOR item IN SELECT * FROM (VALUES
    (unijui,campus_name,campus,CASE WHEN done THEN ARRAY['Q-S-28'] ELSE ARRAY['Q-S-25'] END),
    (emater,'Emater Ascar',NULL,CASE WHEN done THEN ARRAY['Q-S-25']||retained ELSE retained END),
    (aenorgs,'AENORGS',NULL,ARRAY['Q-S-21','Q-S-22','Q-S-23']),
    (setrem,'SETREM',NULL,ARRAY['Q-S-27'])
  ) x(id,beneficiary,exhibitor,codes) LOOP
    IF NOT EXISTS (SELECT FROM public.commercial_space_cessions c
       WHERE c.id=item.id AND c.project_id=project AND c.edition=2028 AND c.modality='NON_COMMERCIAL'
         AND c.beneficiary=item.beneficiary AND c.exhibitor_id IS NOT DISTINCT FROM item.exhibitor
         AND c.marker IS NULL AND c.total=0 AND c.purpose=CASE WHEN item.id=emater THEN 'Espaço cedido por patrocínio'
           WHEN done THEN purpose_text ELSE prev END)
       OR ARRAY(SELECT public_identifier FROM public.commercial_lots WHERE cession_id=item.id ORDER BY public_identifier)<>item.codes
    THEN RAISE EXCEPTION 'Operação ou abrangência divergente: %',item.id; END IF;
  END LOOP;

  FOR item IN SELECT * FROM (VALUES
    ('25',s25,'f90a686a-ed3b-4ca2-b3ca-cc1656488d2c'::uuid),
    ('28',s28,'07d928a6-8db4-426b-9ee7-7e24d95bee46'::uuid)
  ) x(num,lid,eid) LOOP
    IF (SELECT count(*) FROM public.commercial_lots WHERE project_id=project AND archived_at IS NULL
      AND public_identifier='Q-S-'||item.num)<>1 OR NOT EXISTS (
      SELECT FROM public.commercial_lots l JOIN public.map_entities e ON e.id=l.entity_id
      JOIN public.map_segments s ON s.id=e.segment_id AND s.project_id=project AND s.is_active AND s.slug='exporural'
      JOIN public.map_entities q ON q.id=e.parent_entity_id AND q.project_id=project AND NOT q.is_archived AND q.public_identifier='QUADRA-S'
      WHERE l.id=item.lid AND l.project_id=project AND l.archived_at IS NULL AND l.block='S' AND l.lot_number=item.num
        AND l.public_identifier='Q-S-'||item.num AND e.id=item.eid AND e.public_identifier=l.public_identifier
        AND e.project_id=project AND NOT e.is_archived AND l.official_area_sqm=450
        AND l.commercial_package_role IS NULL AND l.commercial_unit='SQUARE_METER'
        AND (SELECT count(*) FROM public.map_entity_geometries g WHERE g.entity_id=e.id AND g.project_id=project AND g.is_current)=1)
    THEN RAISE EXCEPTION 'Q-S-%: identidade, área ou geometria divergente',item.num; END IF;
  END LOOP;

  IF NOT done THEN
    IF EXISTS (SELECT FROM public.lot_contracts c LEFT JOIN public.lot_contract_versions v ON v.contract_id=c.id
        WHERE c.cession_id IN (unijui,emater,aenorgs,setrem) OR c.lot_id IN (s25,s28) OR v.covered_lot_ids && ARRAY[s25,s28])
      OR EXISTS (SELECT FROM public.lot_contract_lots WHERE lot_id IN (s25,s28))
      OR EXISTS (SELECT FROM public.lot_sales WHERE lot_id IN (s25,s28))
      OR EXISTS (SELECT FROM public.lot_sale_order_items WHERE lot_id IN (s25,s28))
      OR EXISTS (SELECT FROM public.map_activity_logs WHERE project_id=project AND
        ((lot_id=s28 AND action LIKE 'SPACE_CE%') OR after_state->>'migration'=revision))
      OR (SELECT count(*) FROM public.commercial_sale_eligibility WHERE lot_id IN (s25,s28)
          AND NOT (has_active_negotiation OR has_active_reservation OR has_active_sale)
          AND ((lot_id=s28 AND is_sellable) OR (lot_id=s25 AND ineligible_reason='ESPACO_CEDIDO')))<>2
    THEN RAISE EXCEPTION 'Q-S-25 / Q-S-28: conferir contratos, vendas, bloqueios ou histórico'; END IF;

    SELECT to_jsonb(t) INTO STRICT snapshot FROM (
      SELECT l.id,l.entity_id,l.status,l.public_identifier,l.official_area_sqm,
        jsonb_build_object('renewal',p.renovacao_total,'second',p.segunda_total,
          'defaultRenewal',p.renovacao_default_total,'defaultSecond',p.segunda_default_total) pricing
      FROM public.commercial_lots l JOIN public.commercial_lot_pricing_2028 p ON p.lot_id=l.id
      WHERE l.id=s28 AND l.status='AVAILABLE' AND l.cession_id IS NULL AND p.resolution_status='OK'
    ) t;
    IF snapshot->'pricing' IS DISTINCT FROM prices THEN RAISE EXCEPTION 'Q-S-28: revisar tabela'; END IF;

    INSERT INTO public.map_activity_logs(org_id,project_id,action,reason,before_state,after_state,actor_user_id)
      SELECT org,project,'SPACE_CESSION_PURPOSE_CORRECTED','Grafia oficial da Exporural',
        jsonb_build_object('cession_id',id,'purpose',purpose),
        jsonb_build_object('cession_id',id,'purpose',purpose_text,'migration',revision),auth.uid()
      FROM public.commercial_space_cessions WHERE id IN (aenorgs,unijui,setrem);
    UPDATE public.commercial_space_cessions SET purpose=purpose_text WHERE id IN (aenorgs,unijui,setrem);

    -- Retificar as duas operações existentes sem reabrir S25 nem criar outra operação.
    UPDATE public.commercial_lots SET status='UNAVAILABLE',cession_id=unijui,cession_value=0,
      cession_original_pricing=snapshot->'pricing',updated_at=clock_timestamp()
      WHERE id=s28 AND cession_id IS NULL AND status='AVAILABLE';
    IF NOT FOUND THEN RAISE EXCEPTION 'Q-S-28: disponibilidade alterada'; END IF;
    INSERT INTO public.map_activity_logs(org_id,project_id,lot_id,entity_id,action,reason,before_state,after_state,actor_user_id)
      SELECT org,project,s28,entity_id,'SPACE_CEDED',purpose_text,snapshot,
        jsonb_build_object('cession_id',unijui,'beneficiary',campus_name,'value',0,'migration',revision),auth.uid()
      FROM public.commercial_lots WHERE id=s28;

    -- Exceção restrita à troca exata do S25 nesta transação, como na 0057.
    guard_def := pg_get_functiondef('app_private.guard_cession_assignment()'::regprocedure);
    EXECUTE replace(guard_def,'BEGIN',format($one$BEGIN
      IF TG_OP='UPDATE' AND current_user=%L AND OLD.id=%L AND OLD.cession_id=%L AND NEW.cession_id=%L
        AND (to_jsonb(NEW)-'cession_id'-'updated_at')=(to_jsonb(OLD)-'cession_id'-'updated_at')
      THEN RETURN NEW; END IF;$one$,current_user,s25,unijui,emater));
    UPDATE public.commercial_lots SET cession_id=emater,updated_at=clock_timestamp() WHERE id=s25 AND cession_id=unijui;
    IF NOT FOUND THEN RAISE EXCEPTION 'Q-S-25: origem alterada'; END IF;
    EXECUTE guard_def;
    INSERT INTO public.map_activity_logs(org_id,project_id,lot_id,entity_id,action,reason,before_state,after_state,actor_user_id)
      SELECT org,project,s25,entity_id,'SPACE_CESSION_TRANSFERRED','Retificação na Exporural 2028: S25 da Emater Ascar, S28 da UNIJUÍ',
        jsonb_build_object('cession_id',unijui,'beneficiary',campus_name,'code',public_identifier,'codes',ARRAY['Q-S-25'],'pricing',original),
        jsonb_build_object('cession_id',emater,'beneficiary','Emater Ascar','value',0,'remaining',ARRAY['Q-S-28'],
          'pricing',cession_original_pricing,'transfer_key',revision||':Q-S-25:UNIJUI-EMATER','migration',revision),auth.uid()
      FROM public.commercial_lots WHERE id=s25;
  END IF;

  IF ARRAY(SELECT public_identifier FROM public.commercial_lots WHERE cession_id=emater ORDER BY public_identifier)<>ARRAY['Q-S-25']||retained
    OR ARRAY(SELECT id FROM public.commercial_lots WHERE cession_id=unijui)<>ARRAY[s28]
    OR (SELECT count(*) FROM public.commercial_space_cessions WHERE id IN (aenorgs,unijui,setrem) AND purpose=purpose_text)<>3
    OR (SELECT count(*) FROM public.map_activity_logs WHERE project_id=project AND after_state->>'migration'=revision
      AND ((lot_id=s25 AND action='SPACE_CESSION_TRANSFERRED') OR (lot_id=s28 AND action='SPACE_CEDED')
        OR action='SPACE_CESSION_PURPOSE_CORRECTED'))<>5
    OR (SELECT count(*) FROM public.commercial_lots l JOIN public.commercial_sale_eligibility el ON el.lot_id=l.id
      JOIN public.commercial_lot_pricing_2028 p ON p.lot_id=l.id WHERE l.id IN (s25,s28)
        AND l.cession_id=CASE WHEN l.id=s25 THEN emater ELSE unijui END AND l.cession_value=0 AND l.status='UNAVAILABLE'
        AND l.cession_original_pricing=CASE WHEN l.id=s25 THEN original ELSE prices END
        AND NOT el.is_sellable AND el.ineligible_reason='ESPACO_CEDIDO'
        AND p.resolution_status='EXCLUIDO' AND p.renovacao_total=0 AND p.segunda_total=0)<>2
  THEN RAISE EXCEPTION 'Falha na conferência da retificação S25 e S28'; END IF;
END $retifica$;

COMMIT;
