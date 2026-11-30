BEGIN;
-- IDs confirmed against auth.users and active membership in the Fenasoja organization.
-- Role is a selection check separating duplicate names, never a role assignment.
DO $grant$
DECLARE
  target_org CONSTANT uuid := '985888b8-155f-4bbe-b6b9-6bef2893d99b';
  selected record;
BEGIN
  IF NOT EXISTS (SELECT FROM public.organizations WHERE id=target_org) THEN RETURN; END IF;
  FOR selected IN SELECT * FROM (VALUES
    ('b8fd1e36-b46c-4eff-bb75-372b676ce123'::uuid,'admin'),
    ('b664fc22-69d3-40f1-8370-16b8a07ec402'::uuid,'admin'),
    ('e0ada2e5-4440-4d15-91bd-aa4160247113'::uuid,'admin'),
    ('742319f2-448c-48e9-8688-65cb84911768'::uuid,'leitura')
  ) AS accounts(user_id,selected_role) LOOP
    IF NOT EXISTS (
      SELECT FROM public.org_members m JOIN auth.users a ON a.id=m.user_id
      WHERE m.org_id=target_org AND m.user_id=selected.user_id
        AND m.is_active AND m.role::text=selected.selected_role
    ) THEN RAISE EXCEPTION 'Conta institucional selecionada mudou. Revalidar antes de conceder acesso.'; END IF;
    INSERT INTO public.user_capabilities(user_id,org_id,capability)
      VALUES(selected.user_id,target_org,'gastronomia_access')
      ON CONFLICT(user_id,org_id,capability) DO NOTHING;
  END LOOP;
END $grant$;
COMMIT;
