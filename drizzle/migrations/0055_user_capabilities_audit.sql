CREATE OR REPLACE FUNCTION public.audit_user_capability_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_row public.user_capabilities;
BEGIN
  IF TG_OP = 'DELETE' THEN v_row := OLD; ELSE v_row := NEW; END IF;
  INSERT INTO public.audit_log(org_id, actor_user_id, entity, entity_id, action, before_data, after_data)
  VALUES (
    v_row.org_id,
    COALESCE(v_actor, '00000000-0000-0000-0000-000000000000'::uuid),
    'user_capabilities',
    v_row.id,
    (CASE WHEN TG_OP = 'DELETE' THEN 'delete' ELSE 'create' END)::public.audit_action,
    CASE WHEN TG_OP = 'DELETE' THEN jsonb_build_object('user_id', v_row.user_id, 'capability', v_row.capability) END,
    CASE WHEN TG_OP = 'INSERT' THEN jsonb_build_object('user_id', v_row.user_id, 'capability', v_row.capability,
      'source', CASE WHEN v_actor IS NULL THEN 'system' ELSE 'user' END) 
      ELSE jsonb_build_object('source', CASE WHEN v_actor IS NULL THEN 'system' ELSE 'user' END) END
  );
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_user_capability_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER user_capabilities_audit
AFTER INSERT OR DELETE ON public.user_capabilities
FOR EACH ROW EXECUTE FUNCTION public.audit_user_capability_change();