BEGIN;
-- The organization directory stores the commission assigned by Equipe alongside the
-- people roster. The existing account grant and both active affiliations are independent.
CREATE OR REPLACE FUNCTION public.gastro_accessible_projects() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT g.project_id FROM public.gastro_projects g
 JOIN public.map_projects p ON p.id=g.project_id AND p.org_id=g.org_id AND NOT p.is_archived
 JOIN public.org_members m ON m.org_id=g.org_id AND m.user_id=(SELECT auth.uid()) AND m.is_active
 WHERE m.role IN ('admin','gestor')
 OR EXISTS(SELECT FROM public.user_capabilities c WHERE c.org_id=m.org_id AND c.user_id=m.user_id
   AND c.capability IN ('gastronomia_access','admin_access','full_access'))
 OR EXISTS(SELECT FROM public.commissions u WHERE u.org_id=m.org_id AND u.slug='gastronomia'
   AND u.is_active AND u.is_official AND NOT u.is_legacy AND (
    u.id=m.commission_id OR EXISTS(
      SELECT FROM public.commission_people cp JOIN public.commission_responsibles r ON r.org_id=cp.org_id AND r.person_id=cp.id
      WHERE cp.org_id=m.org_id AND cp.user_id=m.user_id AND r.commission_id=u.id AND r.active
    )
 ));
$$;

-- The institutional INSERT policy permits onboarding one's own account. Only an
-- institutional manager can make an assignment that grants operational Gastronomia access.
CREATE FUNCTION gastro_private.guard_commission_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT NEW.is_active OR NEW.commission_id IS NULL OR
    (TG_OP='UPDATE' AND ROW(NEW.org_id,NEW.user_id,NEW.is_active,NEW.commission_id)
      IS NOT DISTINCT FROM ROW(OLD.org_id,OLD.user_id,OLD.is_active,OLD.commission_id))
 THEN RETURN NEW; END IF;
 IF NOT EXISTS(
   SELECT FROM public.gastro_projects g JOIN public.commissions c ON c.org_id=g.org_id AND c.id=NEW.commission_id
   WHERE g.org_id=NEW.org_id AND c.slug='gastronomia' AND c.is_official AND c.is_active AND NOT c.is_legacy
 ) THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL AND coalesce(current_setting('role',true),'') NOT IN ('anon','authenticated') THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT FROM public.org_members m WHERE m.org_id=NEW.org_id AND m.user_id=auth.uid()
   AND m.is_active AND m.role IN ('admin','gestor')) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A atribuição da Gastronomia exige gestão institucional da organização.';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION gastro_private.guard_commission_assignment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER gastro_protect_institutional_assignment BEFORE INSERT OR UPDATE OF org_id,user_id,is_active,commission_id
 ON public.org_members FOR EACH ROW EXECUTE FUNCTION gastro_private.guard_commission_assignment();
COMMIT;
