BEGIN;

-- Cartographic lot footprints supply hard-surface masks, tree ground elevations and the
-- Exporural terrace. No commercial inventory table or private metadata is selected.
CREATE OR REPLACE FUNCTION gastro_private.scene_structure(kind text,archived boolean,sellable boolean,metadata jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
 SELECT NOT archived AND metadata->>'pavilionPublicIdentifier' IS NULL AND (kind='SELLABLE_LOT' OR (NOT sellable AND kind IN (
   'QUADRA',
   'PAVILION','BUILDING','RESTAURANT','FOOD_AREA','RESTROOM','CHEMICAL_RESTROOM','GATE','PARKING','ROAD',
   'PEDESTRIAN_PATH','GREEN_AREA','TREE','WATER','ADMINISTRATION','SECURITY','EMERGENCY','SERVICE',
   'ATTRACTION','EVENT_VENUE','LIVESTOCK_AREA','RURAL_EXHIBITION','LANDMARK')))
$$;
REVOKE ALL ON FUNCTION gastro_private.scene_structure(text,boolean,boolean,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.gastro_map_scene(p_project uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  PERFORM public.gastro_assert_project(p_project);
  IF NOT EXISTS(SELECT FROM public.map_segments s WHERE s.project_id=p_project AND s.slug='gastronomia' AND s.is_active)
    THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Segmento da Gastronomia indisponível.'; END IF;
  -- The MapEntity geometry contract is also used by commission_map_park_context.
  -- Render the same physical envelope as the park, without sales, customer names or inventory states.
  SELECT jsonb_build_object('entities',coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'projectId',e.project_id,'layerId',e.layer_id,'parentEntityId',e.parent_entity_id,
    'segmentId',NULL,'publicIdentifier',e.public_identifier,'name',CASE WHEN e.classification='SELLABLE_LOT' THEN 'Terreno '||e.public_identifier ELSE e.name END,'description',NULL,
    'classification',e.classification,'verificationStatus',e.verification_status,'isSellable',false,'isArchived',false,
    'metadata',jsonb_strip_nulls(jsonb_build_object(
      'block',CASE WHEN e.metadata->>'block' ~ '^[A-Z]{1,2}$' THEN e.metadata->>'block' END,
      'areaCode',CASE WHEN e.metadata->>'areaCode'='EXPORURAL' THEN 'EXPORURAL' END,
      'renderMode',CASE WHEN e.metadata->>'renderMode'='outline' THEN 'outline' END,
      'structureModel',CASE WHEN e.metadata->>'structureModel'='chopp-truck' THEN 'chopp-truck' END)),
    'geometry',jsonb_build_object('id',g.id,'type','Polygon','coordinates',g.geometry->'coordinates',
      'elevation',coalesce(g.elevation,0),'extrusionHeight',coalesce(g.extrusion_height,0),'rotation',coalesce(g.rotation,0),
      'geometryVersion',g.version,'calibrationVersion',g.calibration_version)
  ) ORDER BY e.public_identifier,e.id),'[]'::jsonb)) INTO result
  FROM public.map_entities e JOIN public.map_entity_geometries g ON g.project_id=e.project_id AND g.entity_id=e.id AND g.is_current
  WHERE e.project_id=p_project AND gastro_private.scene_structure(e.classification::text,e.is_archived,e.is_sellable,e.metadata)
    AND CASE WHEN jsonb_typeof(g.geometry->'coordinates')='array' THEN jsonb_array_length(g.geometry->'coordinates')>0 ELSE false END;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.gastro_map_scene(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_map_scene(uuid) TO authenticated;

-- Reuse the existing project revision channel for structural updates elsewhere in
-- the park. Several lot, structure and geometry writes coalesce into one revision per transaction.
CREATE OR REPLACE FUNCTION gastro_private.signal_scene_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope uuid; visible boolean;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF TG_TABLE_NAME='map_entities' THEN
      IF ROW(OLD.project_id,OLD.id,OLD.layer_id,OLD.parent_entity_id,OLD.name,OLD.public_identifier,OLD.classification,
         OLD.is_archived,OLD.is_sellable,OLD.verification_status,OLD.metadata->>'pavilionPublicIdentifier',OLD.metadata->>'structureModel',OLD.metadata->>'renderMode',OLD.metadata->>'areaCode',OLD.metadata->>'block')
         IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.id,NEW.layer_id,NEW.parent_entity_id,NEW.name,NEW.public_identifier,NEW.classification,
         NEW.is_archived,NEW.is_sellable,NEW.verification_status,NEW.metadata->>'pavilionPublicIdentifier',NEW.metadata->>'structureModel',NEW.metadata->>'renderMode',NEW.metadata->>'areaCode',NEW.metadata->>'block') THEN RETURN NULL; END IF;
    ELSE
      IF ROW(OLD.project_id,OLD.entity_id,OLD.is_current,OLD.geometry,OLD.elevation,OLD.extrusion_height,OLD.rotation,OLD.version,OLD.calibration_version)
         IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.entity_id,NEW.is_current,NEW.geometry,NEW.elevation,NEW.extrusion_height,NEW.rotation,NEW.version,NEW.calibration_version)
         THEN RETURN NULL; END IF;
    END IF;
  END IF;
  FOR scope IN SELECT DISTINCT project FROM (VALUES (OLD.project_id),(NEW.project_id)) AS affected(project)
    WHERE project IN (SELECT p.project_id FROM public.gastro_projects p)
  LOOP
    IF TG_TABLE_NAME='map_entities' THEN
      visible:=(OLD.project_id=scope AND gastro_private.scene_structure(OLD.classification::text,OLD.is_archived,OLD.is_sellable,OLD.metadata))
        OR (NEW.project_id=scope AND gastro_private.scene_structure(NEW.classification::text,NEW.is_archived,NEW.is_sellable,NEW.metadata));
    ELSE
      visible:=(coalesce(OLD.is_current,false) OR coalesce(NEW.is_current,false)) AND EXISTS(
        SELECT FROM public.map_entities e WHERE e.project_id=scope AND e.id IN(OLD.entity_id,NEW.entity_id)
         AND gastro_private.scene_structure(e.classification::text,e.is_archived,e.is_sellable,e.metadata));
    END IF;
    IF visible THEN
      INSERT INTO public.gastro_map_revisions AS r(project_id) VALUES(scope)
      ON CONFLICT(project_id) DO UPDATE SET revision=r.revision+1,revised_at=clock_timestamp()
        WHERE r.xmin IS DISTINCT FROM pg_current_xact_id()::xid;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION gastro_private.signal_scene_revision() FROM PUBLIC,anon,authenticated;
COMMIT;
