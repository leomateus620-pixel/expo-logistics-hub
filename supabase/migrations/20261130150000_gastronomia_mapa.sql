BEGIN;
-- Project coordinates and the current calibrated base for food points only.
CREATE FUNCTION public.gastro_map_page(p_project uuid,p_offset int DEFAULT 0,p_limit int DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE page jsonb; calibration jsonb;
BEGIN
  PERFORM public.gastro_assert_project(p_project);
  IF p_offset IS NULL OR p_limit IS NULL OR p_offset<0 OR p_limit NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Paginação inválida';
  END IF;
  SELECT jsonb_build_object('reference',CASE WHEN c.reference_image_path='/maps/fenasoja-oficial-2026-park.webp' THEN c.reference_image_path END,
    'x',c.image_offset_x,'z',c.image_offset_y,'sx',c.image_scale_x,'sz',c.image_scale_y,'angle',c.image_rotation_degrees,'status',c.status)
    INTO calibration FROM public.map_calibrations c WHERE c.project_id=p_project ORDER BY c.version DESC LIMIT 1;
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.id),'[]'::jsonb) INTO page FROM (
    SELECT p.id,p.name,p.status,p.structure_id,p.structure_name,p.structure_type,
      e.metadata->'gastronomyMarkerPosition' marker,g.geometry->'coordinates' rings
    FROM gastro_private.points p JOIN public.map_entities e ON e.project_id=p.project_id AND e.id=p.entity_id
    LEFT JOIN public.map_entity_geometries g ON g.project_id=p.project_id AND g.entity_id=p.structure_id AND g.is_current
    WHERE p.project_id=p_project ORDER BY p.id LIMIT p_limit OFFSET p_offset
  ) q;
  RETURN jsonb_build_object('points',page,'calibration',calibration,'consulted_at',statement_timestamp());
END $$;
REVOKE ALL ON FUNCTION public.gastro_map_page(uuid,int,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_map_page(uuid,int,int) TO authenticated;
COMMIT;
