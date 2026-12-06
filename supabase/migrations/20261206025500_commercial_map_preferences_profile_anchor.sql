-- Preferências pessoais do Mapa Comercial: compatibilidade com contas sem linha em public.profiles.
-- Idempotente e aditiva. A FK de commercial_map_user_preferences permanece em profiles(user_id)
-- (regra da plataforma: só profiles e user_roles referenciam auth.users). Para que a preferência
-- dependa apenas da identidade autenticada, um gatilho BEFORE INSERT garante a linha mínima do
-- PRÓPRIO perfil no primeiro salvamento real, na mesma transação. Não há backfill, perfis
-- existentes não são modificados e nenhuma permissão, grant ou política é criada ou alterada.

CREATE OR REPLACE FUNCTION app_private.commercial_map_preferences_ensure_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Só a própria conta autenticada; qualquer outro caso segue para a RLS e a FK decidirem.
  IF v_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_uid THEN
    RETURN NEW;
  END IF;
  -- Mesma linha mínima de public.handle_new_user(); nunca altera um perfil existente.
  INSERT INTO public.profiles (user_id, full_name)
  SELECT u.id, coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), '')
  FROM auth.users AS u
  WHERE u.id = v_uid
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION app_private.commercial_map_preferences_ensure_profile()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS commercial_map_preferences_ensure_profile
  ON public.commercial_map_user_preferences;
CREATE TRIGGER commercial_map_preferences_ensure_profile
  BEFORE INSERT ON public.commercial_map_user_preferences
  FOR EACH ROW EXECUTE FUNCTION app_private.commercial_map_preferences_ensure_profile();
