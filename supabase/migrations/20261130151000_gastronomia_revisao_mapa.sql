BEGIN;

CREATE TABLE public.gastro_map_revisions (
  project_id uuid PRIMARY KEY REFERENCES public.gastro_projects(project_id) ON DELETE CASCADE,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
  revised_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.gastro_map_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gastro_map_revisions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.gastro_map_revisions TO authenticated;
CREATE POLICY gastro_map_revision_read ON public.gastro_map_revisions FOR SELECT TO authenticated
  USING(project_id IN(SELECT public.gastro_accessible_projects()));

-- Publish only the revision. The consumer refetches the narrow, authorized projection.
CREATE FUNCTION gastro_private.signal_map_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope uuid; changed boolean;
BEGIN
  FOR scope IN SELECT DISTINCT project FROM (VALUES(OLD.project_id),(NEW.project_id)) AS scopes(project)
    WHERE project IN(SELECT project_id FROM public.gastro_projects)
  LOOP
    CASE TG_TABLE_NAME
    WHEN 'commercial_lots' THEN
      changed:=coalesce(OLD.commercial_unit='FOOD_POINT',false) OR coalesce(NEW.commercial_unit='FOOD_POINT',false);
      IF TG_OP='UPDATE' AND ROW(OLD.project_id,OLD.id,OLD.entity_id,OLD.display_name,OLD.status,OLD.archived_at,OLD.commercial_unit)
        IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.id,NEW.entity_id,NEW.display_name,NEW.status,NEW.archived_at,NEW.commercial_unit) THEN changed:=false; END IF;
    WHEN 'map_entities' THEN
      changed:=coalesce(NEW.classification='FOOD_POINT',false) OR coalesce(OLD.classification='FOOD_POINT',false) OR EXISTS(
        SELECT FROM public.map_entities child WHERE child.project_id=scope AND child.parent_entity_id IN(OLD.id,NEW.id)
          AND child.classification='FOOD_POINT' AND NOT child.is_archived);
      IF TG_OP='UPDATE' AND ROW(OLD.project_id,OLD.id,OLD.name,OLD.classification,OLD.parent_entity_id,OLD.segment_id,OLD.is_archived,OLD.metadata->'gastronomyMarkerPosition')
        IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.id,NEW.name,NEW.classification,NEW.parent_entity_id,NEW.segment_id,NEW.is_archived,NEW.metadata->'gastronomyMarkerPosition') THEN changed:=false; END IF;
    WHEN 'map_entity_geometries' THEN
      changed:=(coalesce(OLD.is_current,false) OR coalesce(NEW.is_current,false)) AND EXISTS (
        SELECT FROM public.map_entities child WHERE child.project_id=scope AND child.parent_entity_id IN(OLD.entity_id,NEW.entity_id)
          AND child.classification='FOOD_POINT' AND NOT child.is_archived);
      IF TG_OP='UPDATE' AND ROW(OLD.project_id,OLD.entity_id,OLD.is_current,OLD.geometry)
        IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.entity_id,NEW.is_current,NEW.geometry) THEN changed:=false; END IF;
    WHEN 'map_calibrations' THEN changed:=true;
    WHEN 'map_segments' THEN
      changed:=coalesce(OLD.slug='gastronomia',false) OR coalesce(NEW.slug='gastronomia',false);
      IF TG_OP='UPDATE' AND ROW(OLD.project_id,OLD.slug,OLD.is_active)
        IS NOT DISTINCT FROM ROW(NEW.project_id,NEW.slug,NEW.is_active) THEN changed:=false; END IF;
    END CASE;
    IF changed THEN
      INSERT INTO public.gastro_map_revisions AS r(project_id) VALUES(scope) ON CONFLICT(project_id) DO UPDATE
        SET revision=r.revision+1,revised_at=clock_timestamp()
        WHERE r.xmin IS DISTINCT FROM pg_current_xact_id()::xid;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION gastro_private.signal_map_revision() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER gastro_map_sale_revision AFTER INSERT OR DELETE OR UPDATE OF project_id,id,entity_id,display_name,status,archived_at,commercial_unit
 ON public.commercial_lots FOR EACH ROW EXECUTE FUNCTION gastro_private.signal_map_revision();
CREATE TRIGGER gastro_map_entity_revision AFTER INSERT OR DELETE OR UPDATE OF project_id,id,name,classification,parent_entity_id,segment_id,is_archived,metadata
 ON public.map_entities FOR EACH ROW EXECUTE FUNCTION gastro_private.signal_map_revision();
CREATE TRIGGER gastro_map_shape_revision AFTER INSERT OR DELETE OR UPDATE OF project_id,entity_id,is_current,geometry
 ON public.map_entity_geometries FOR EACH ROW EXECUTE FUNCTION gastro_private.signal_map_revision();
CREATE TRIGGER gastro_map_calibration_revision AFTER INSERT OR DELETE OR UPDATE OF project_id,reference_image_path,image_offset_x,image_offset_y,image_scale_x,image_scale_y,image_rotation_degrees,status,version
 ON public.map_calibrations FOR EACH ROW EXECUTE FUNCTION gastro_private.signal_map_revision();
CREATE TRIGGER gastro_map_segment_revision AFTER INSERT OR DELETE OR UPDATE OF project_id,slug,is_active
 ON public.map_segments FOR EACH ROW EXECUTE FUNCTION gastro_private.signal_map_revision();

ALTER PUBLICATION supabase_realtime ADD TABLE public.gastro_map_revisions;
COMMIT;
