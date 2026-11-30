-- Reviewed independently against the cadastral segment / parent UUIDs. The
-- digest freezes the actual sorted lot IDs; counts alone cannot pass this gate.
DO $review$
DECLARE
  project constant uuid := '0538d132-34dd-4347-a33c-526edac7339c';
  item record; ids uuid[]; linked uuid[]; source_id uuid;
  vehicle_exceptions constant uuid[] := ARRAY[
    'a19b9bad-8423-42bf-8b69-6088733c50e0',
    '3805db8d-eca2-4b44-8e50-c2a4e552edd6',
    'de0688b5-1f3d-43c7-b5a9-cd8dfc615da7',
    '720b8426-8099-4322-97e6-22486371b6de',
    '5cfb248c-75d7-41f4-bd32-bd3f85ff03f5',
    '3bfef463-ccaa-4590-a2cf-a6efb19d705e',
    '9f66fb52-fe56-4a2c-92e3-d0d0b88897e4',
    '3daeacfb-ea49-4410-b467-0da4296a784f',
    '5dbcb67a-1b2c-4df6-8bb9-65cc2e414b6a',
    '9de051d7-8fb8-4aaf-955a-6eef60796282',
    '79979e00-1215-47b1-971c-acb2f1873906',
    '5ea57dcf-bb10-41f4-823e-f707d38c70b2'
  ]::uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.map_projects WHERE id=project) THEN RETURN; END IF;
  INSERT INTO app_private.park_publication(project_id) VALUES(project);
  FOR item IN SELECT * FROM (VALUES
    ('pavilhao-1','79613909-7b3b-4935-bb7b-106f32ba925f'::uuid,NULL::uuid,190,'96621564886f7080acadd7f132665bb42734b845ea2a9f5662301ce5ffc0dd46'),
    ('pavilhao-3','1023eed6-1c09-40cc-94f2-14df5452d767'::uuid,NULL::uuid,214,'6a1c1c764d7a36c647cadc452ba6e25dece4be66828bc8b44bd02f216720417b'),
    ('pavilhao-5','93e05f88-fa8e-4cc3-8294-f3f7fbd29053'::uuid,NULL::uuid,81,'047fb2dc4d5e1be8a98726382b4f79c12c3735e967a60e5076f6b94f9eeb5ebf'),
    ('pavilhao-8','fd3ad68b-e587-4655-93e0-879e997cbea9'::uuid,NULL::uuid,114,'413dcdb46001dda2d61507f572909e219bae031437dcedb37648a88447b7d10c'),
    ('pavilhao-12','a020da30-9d3c-4d1b-8851-379f067eacdd'::uuid,NULL::uuid,258,'cf50f69d57e4b16c32cf2c6598337b2a0583cc351fd91bb9f63295a43760fa2e'),
    ('pavilhao-13','e8e160bb-bed0-4c88-8dbd-cfb4db54c211'::uuid,NULL::uuid,104,'c19e9aad43446341b384d4cee0269b80776660590f2c7562bc88a4b15773cc56'),
    ('pavilhao-14','9e6158b2-a96b-4919-9b47-eed33205737d'::uuid,NULL::uuid,186,'8ab4e8a361f3c967ba276404d262114b881826220b058b2213a8666202c81317'),
    ('exporural',NULL::uuid,'feb6fcb7-5bc4-4725-ad74-d408a7b56522'::uuid,108,'bee67659ca3f7fa625dce0924842ab1a494a739e3e119e6fc004b87c10867334'),
    ('industria-comercio-servicos-externo',NULL::uuid,'a9c4e36d-acd3-4211-b56a-3e1d1359e073'::uuid,105,'a21979fafa24a6ce0747105ace63026f13a8c7edfa03742ee9d46afdada94692'),
    ('espaco-automovel',NULL::uuid,'690c21cb-51b0-43df-b73e-a38960521df5'::uuid,64,'0e28d449f81a6661a56013d990bcd22e56390f33fc125f6f1853ae80af08c883')
  ) approved(slug,pavilion,segment,n,digest) LOOP
    SELECT array_agg(l.id ORDER BY l.id) INTO ids
    FROM public.commercial_lots l JOIN public.map_entities e ON e.id=l.entity_id
    WHERE l.project_id=project AND e.project_id=project AND l.archived_at IS NULL AND NOT e.is_archived AND (
      (item.pavilion IS NOT NULL AND e.parent_entity_id=item.pavilion AND e.classification IN ('INTERNAL_STAND','FOOD_POINT')) OR
      (item.pavilion IS NULL AND e.classification='SELLABLE_LOT' AND
        (e.segment_id=item.segment OR (item.slug='espaco-automovel' AND e.segment_id IS NULL AND e.id=ANY(vehicle_exceptions))))
    );
    IF cardinality(ids) IS DISTINCT FROM item.n OR
       encode(sha256(convert_to(array_to_string(ids,','),'UTF8')),'hex') IS DISTINCT FROM item.digest THEN
      RAISE EXCEPTION 'PARK_REVIEW_REQUIRED (%)',item.slug;
    END IF;
    SELECT id INTO source_id FROM public.public_map_links WHERE project_id=project AND slug=item.slug;
    SELECT array_agg(DISTINCT l.id ORDER BY l.id) INTO linked FROM public.public_map_scope_entity_ids(source_id) m
      JOIN public.commercial_lots l ON l.entity_id=m.entity_id AND l.project_id=project AND l.archived_at IS NULL;
    IF linked IS DISTINCT FROM ids THEN RAISE EXCEPTION 'PARK_SCOPE_MISMATCH (%)',item.slug; END IF;
    INSERT INTO app_private.park_scopes(slug,link_id,pavilion_id,approved_lots,active)
      VALUES(item.slug,source_id,item.pavilion,ids,true);
  END LOOP;
END $review$;
