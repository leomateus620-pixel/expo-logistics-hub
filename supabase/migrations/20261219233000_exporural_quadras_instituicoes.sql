BEGIN;

-- Shared by both entry points. Check current server eligibility *after* taking
-- lot locks and resolving exact retries in the existing canonical routine.
DO $upgrade$
DECLARE
  fn regprocedure := 'app_private.create_space_cession(uuid,uuid,text,uuid,text,uuid[],text)'::regprocedure;
  src text := pg_get_functiondef(fn);
  anchor text := 'OR l.commercial_unit<>''SQUARE_METER''';
BEGIN
  IF position('commercial_sale_eligibility' in src)=0 THEN
    IF position(anchor in src)=0 THEN RAISE EXCEPTION 'Revisar create_space_cession'; END IF;
    EXECUTE replace(src,anchor,$check$OR l.commercial_package_role IS NOT NULL OR e.project_id<>p_project
    OR NOT EXISTS (SELECT FROM commercial_sale_eligibility el
      WHERE el.lot_id=l.id AND el.project_id=p_project AND el.is_sellable)
    OR l.commercial_unit<>'SQUARE_METER'$check$);
  END IF;
END $upgrade$;

CREATE OR REPLACE FUNCTION public.register_fair_space_cession(
  p_id uuid,p_project uuid,p_purpose text,p_lots uuid[]
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT FROM map_projects WHERE id=p_project AND NOT is_archived
      AND map_has_explicit_capability(org_id,'map.manage_sales')) THEN
    RAISE EXCEPTION 'MAP_PERMISSION_DENIED';
  END IF;
  RETURN app_private.create_space_cession(p_id,p_project,'Fenasoja',NULL,p_purpose,p_lots,'FENASOJA');
END $$;
REVOKE ALL ON FUNCTION public.register_fair_space_cession(uuid,uuid,text,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_fair_space_cession(uuid,uuid,text,uuid[]) TO authenticated;

-- Show transfer history only through the existing, permission-checked detail.
DO $history$
DECLARE
  src text := pg_get_functiondef('public.space_cession_detail(uuid)'::regprocedure);
  anchor text := '''createdAt'',op.created_at,';
BEGIN
  IF position('SPACE_CESSION_TRANSFERRED' in src)=0 THEN
    IF position(anchor in src)=0 THEN RAISE EXCEPTION 'Revisar space_cession_detail'; END IF;
    EXECUTE replace(src,anchor,anchor||$projection$
    'transfers',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'at',a.created_at,'code',a.before_state->>'code','from',a.before_state->>'beneficiary',
      'to',a.after_state->>'beneficiary','previousLots',a.before_state->'codes') ORDER BY a.created_at)
      FROM map_activity_logs a WHERE a.project_id=op.project_id AND a.action='SPACE_CESSION_TRANSFERRED'
        AND op.id::text IN (a.before_state->>'cession_id',a.after_state->>'cession_id')),'[]'::jsonb),$projection$);
  END IF;
END $history$;

DO $assign$
DECLARE
  project constant uuid := '0538d132-34dd-4347-a33c-526edac7339c';
  emater constant uuid := 'e02f21cc-345d-4882-8dd2-a916b937ab64';
  aenorgs constant uuid := '805b6580-d024-4e61-b6cd-d24f3a987bbd';
  unijui constant uuid := '0fe4d599-fd7b-47af-95b7-1254cf675fae';
  setrem constant uuid := '454792cf-b668-4fb2-9b57-0324ce60f2af';
  campus constant uuid := '504ef1ab-017b-4ec5-939a-68007c8597c9';
  purpose_text constant text := 'Cessão de espaço na Expo Rural 2028';
  transfer_key constant text := '20261219233000:Q-S-25:EMATER-UNIJUI';
  s25 constant uuid := 'a6ec0be5-593e-406f-a2ef-0fda8c3448f2';
  a_lots constant uuid[] := ARRAY['7e73fba0-6ae1-474a-8813-8c95a9a97226','f02bfbfe-990b-443f-b88f-377f34c81976','fb2fb1ad-8505-4a80-9b4a-157e6938887b']::uuid[];
  t_lots constant uuid[] := ARRAY['e0b1f174-92bb-4184-b418-863139685f7a']::uuid[];
  targets constant uuid[] := a_lots || ARRAY[s25] || t_lots;
  remaining constant text[] := ARRAY['Q-S-26','Q-V-01','Q-V-02','Q-V-03','Q-V-04','Q-V-05'];
  org uuid;
  name_campus text;
  source_id uuid;
  original jsonb;
  before_codes text[];
  guard_def text;
  item record;
  op uuid;
BEGIN
  SELECT org_id INTO STRICT org FROM public.map_projects WHERE id=project AND NOT is_archived;
  SELECT trade_name INTO STRICT name_campus FROM public.commercial_exhibitors
    WHERE id=campus AND org_id=org AND trade_name='UNIJUI CAMPUS SANTA ROSA' FOR SHARE;
  FOREACH op IN ARRAY ARRAY[unijui,setrem,aenorgs,emater] LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(op::text,0));
  END LOOP;
  PERFORM 1 FROM public.commercial_space_cessions WHERE id IN (emater,aenorgs,unijui,setrem) ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.commercial_lots WHERE id=ANY(targets) ORDER BY id FOR UPDATE;
  FOR item IN SELECT * FROM (VALUES
    ('21',a_lots[1],'81e03fc0-99c0-418a-844f-364327444ba8'::uuid,aenorgs),
    ('22',a_lots[2],'bc83f8bb-6428-407c-bde9-d11dbb832672'::uuid,aenorgs),
    ('23',a_lots[3],'4b2598ce-5a16-4ef3-80c7-452accd44010'::uuid,aenorgs),
    ('25',s25,'f90a686a-ed3b-4ca2-b3ca-cc1656488d2c'::uuid,unijui),
    ('27',t_lots[1],'913eacb9-f2bf-42f8-bb8d-18c644219dc1'::uuid,setrem)
  ) x(num,lid,eid,dest) LOOP
    IF (SELECT count(*) FROM public.commercial_lots WHERE project_id=project AND archived_at IS NULL
          AND public_identifier='Q-S-'||item.num)<>1 OR NOT EXISTS (
      SELECT FROM public.commercial_lots l
      JOIN public.map_entities e ON e.id=l.entity_id AND e.project_id=project AND NOT e.is_archived
      JOIN public.map_segments s ON s.id=e.segment_id AND s.project_id=project AND s.is_active AND s.slug='exporural'
      JOIN public.map_entities q ON q.id=e.parent_entity_id AND q.project_id=project AND NOT q.is_archived AND q.public_identifier='QUADRA-S'
      WHERE l.id=item.lid AND l.entity_id=item.eid AND l.project_id=project AND l.archived_at IS NULL
        AND l.block='S' AND l.lot_number=item.num AND l.public_identifier='Q-S-'||item.num
        AND l.public_identifier=e.public_identifier AND l.official_area_sqm=450 AND l.commercial_package_role IS NULL
        AND l.commercial_unit='SQUARE_METER'
        AND (SELECT count(*) FROM public.map_entity_geometries g WHERE g.entity_id=e.id AND g.project_id=project AND g.is_current)=1
    ) THEN RAISE EXCEPTION 'Q-S-%: identidade, área ou geometria divergente',item.num; END IF;
    IF NOT EXISTS (
      SELECT FROM public.commercial_lots l JOIN public.commercial_sale_eligibility el ON el.lot_id=l.id
      WHERE l.id=item.lid AND NOT (el.has_active_sale OR el.has_active_reservation OR el.has_active_negotiation)
        AND ((l.cession_id IS NULL AND el.is_sellable AND l.status='AVAILABLE')
          OR l.cession_id=item.dest OR (l.id=s25 AND l.cession_id=emater))
    ) OR EXISTS (SELECT FROM public.lot_sale_order_items i WHERE i.lot_id=item.lid)
      OR EXISTS (SELECT FROM public.lot_sales WHERE lot_id=item.lid AND status<>'REVERTED')
      OR EXISTS (SELECT FROM public.lot_contract_lots WHERE lot_id=item.lid AND removed_at IS NULL)
      OR EXISTS (SELECT FROM public.lot_contracts c LEFT JOIN public.lot_contract_versions v ON v.contract_id=c.id
        WHERE c.cession_id IS DISTINCT FROM item.dest AND (c.lot_id=item.lid OR item.lid=ANY(v.covered_lot_ids)
          OR (item.lid=s25 AND c.cession_id=emater AND c.is_active AND v.covered_lot_ids IS NULL)))
    THEN RAISE EXCEPTION 'Q-S-%: vínculo, venda ou contrato incompatível',item.num; END IF;
  END LOOP;

  SELECT cession_id,cession_original_pricing INTO STRICT source_id,original FROM public.commercial_lots WHERE id=s25;
  SELECT array_agg(public_identifier ORDER BY public_identifier) INTO before_codes FROM public.commercial_lots WHERE cession_id=emater;
  IF NOT EXISTS (SELECT FROM public.commercial_space_cessions WHERE id=emater AND project_id=project AND beneficiary='Emater Ascar' AND marker IS NULL)
    OR array_remove(before_codes,'Q-S-25') IS DISTINCT FROM remaining
    OR NOT EXISTS (SELECT FROM public.commercial_lots WHERE cession_id=emater AND public_identifier='Q-S-26' AND id='a39b8f10-a566-484b-a563-7dc66a2b2429')
  THEN RAISE EXCEPTION 'Composição da Emater divergente'; END IF;

  PERFORM app_private.create_space_cession(aenorgs,project,'AENORGS',NULL,purpose_text,a_lots,NULL);
  IF source_id=emater THEN
    IF NOT (original @> '{"renewal":6300,"second":6930,"defaultRenewal":6300,"defaultSecond":6930}')
      OR NOT EXISTS (SELECT FROM public.map_activity_logs WHERE lot_id=s25 AND action='SPACE_CEDED' AND after_state->>'cession_id'=emater::text)
      OR EXISTS (SELECT FROM public.map_activity_logs WHERE lot_id=s25 AND action='SPACE_CESSION_TRANSFERRED')
    THEN RAISE EXCEPTION 'Q-S-25: revisar histórico e preços'; END IF;
    INSERT INTO public.commercial_space_cessions(id,project_id,edition,beneficiary,exhibitor_id,purpose)
      VALUES(unijui,project,2028,name_campus,campus,purpose_text);
    -- Transaction-local exception for one exact OLD/NEW pair. No trigger is
    -- disabled, no other session sees it, and no transfer API remains.
    guard_def := pg_get_functiondef('app_private.guard_cession_assignment()'::regprocedure);
    EXECUTE replace(guard_def,'BEGIN',format($one$BEGIN
      IF TG_OP='UPDATE' AND current_user=%L AND OLD.id=%L AND OLD.cession_id=%L AND NEW.cession_id=%L
        AND (to_jsonb(NEW)-'cession_id'-'updated_at')=(to_jsonb(OLD)-'cession_id'-'updated_at')
      THEN RETURN NEW; END IF;$one$,current_user,s25,emater,unijui));
    UPDATE public.commercial_lots SET cession_id=unijui, updated_at=clock_timestamp() WHERE id=s25 AND cession_id=emater;
    IF NOT FOUND THEN RAISE EXCEPTION 'Q-S-25: origem alterada'; END IF;
    EXECUTE guard_def;
    INSERT INTO public.map_activity_logs(org_id,project_id,lot_id,entity_id,action,reason,before_state,after_state,actor_user_id)
      SELECT org,project,s25,entity_id,'SPACE_CESSION_TRANSFERRED','Transferência parcial do S25 da Emater Ascar à UNIJUÍ na Expo Rural 2028',
        jsonb_build_object('cession_id',emater,'beneficiary','Emater Ascar','code',public_identifier,'codes',before_codes,'pricing',original),
        jsonb_build_object('cession_id',unijui,'beneficiary',name_campus,'value',0,'remaining',remaining,
          'pricing',cession_original_pricing,'transfer_key',transfer_key,'migration','20261219233000'),auth.uid()
      FROM public.commercial_lots WHERE id=s25;
  ELSE
    IF source_id IS NULL AND EXISTS(SELECT FROM public.map_activity_logs WHERE lot_id=s25 AND action LIKE 'SPACE_CE%')
      THEN RAISE EXCEPTION 'Q-S-25: histórico sem vínculo ativo'; END IF;
    PERFORM app_private.create_space_cession(unijui,project,name_campus,campus,purpose_text,ARRAY[s25],NULL);
  END IF;
  PERFORM app_private.create_space_cession(setrem,project,'SETREM',NULL,purpose_text,t_lots,NULL);
  IF (SELECT array_agg(public_identifier ORDER BY public_identifier) FROM public.commercial_lots WHERE cession_id=emater)
       IS DISTINCT FROM remaining
    OR (SELECT count(*) FROM public.commercial_lots WHERE cession_id IN (aenorgs,unijui,setrem))<>5
    OR (SELECT count(*) FROM public.commercial_lots l JOIN public.commercial_space_cessions c ON c.id=l.cession_id
        JOIN public.commercial_sale_eligibility el ON el.lot_id=l.id JOIN public.commercial_lot_pricing_2028 p ON p.lot_id=l.id
        WHERE l.id=ANY(targets) AND l.cession_id=CASE WHEN l.id=s25 THEN unijui WHEN l.id=ANY(a_lots) THEN aenorgs ELSE setrem END
          AND c.marker IS NULL AND c.total=0 AND c.modality='NON_COMMERCIAL' AND l.status='UNAVAILABLE' AND l.cession_value=0
          AND l.cession_original_pricing @> '{"renewal":6300,"second":6930,"defaultRenewal":6300,"defaultSecond":6930}'
          AND (l.id<>s25 OR original IS NULL OR l.cession_original_pricing=original)
          AND p.resolution_status='EXCLUIDO' AND p.renovacao_total=0 AND p.segunda_total=0
          AND NOT el.is_sellable AND el.ineligible_reason='ESPACO_CEDIDO')<>5
  THEN RAISE EXCEPTION 'Conferência final das cessões da quadra S falhou'; END IF;
END $assign$;

COMMIT;
