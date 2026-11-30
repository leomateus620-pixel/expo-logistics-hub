BEGIN;

-- A supplier may be archived while another operator links it to a different lot.
-- Serialize the short catalog writes before their separate business checks.
ALTER FUNCTION public.gastro_save_catalog(uuid,uuid,text,jsonb) SET SCHEMA gastro_private;
REVOKE ALL ON FUNCTION gastro_private.gastro_save_catalog(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.gastro_save_catalog(p_project uuid,p_request uuid,p_kind text,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.gastro_assert_project(p_project);
  PERFORM pg_advisory_xact_lock(hashtextextended('gastro:catalog:'||p_project::text,0));
  RETURN gastro_private.gastro_save_catalog(p_project,p_request,p_kind,p_data);
END $$;
REVOKE ALL ON FUNCTION public.gastro_save_catalog(uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_save_catalog(uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
