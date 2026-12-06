-- Preferências pessoais do Mapa Comercial: minimização do perfil criado no primeiro salvamento.
-- Idempotente. Substitui apenas o corpo de app_private.commercial_map_preferences_ensure_profile():
-- a linha mínima do PRÓPRIO perfil leva só user_id e full_name vazio, sem ler metadados da conta.
-- A FK de profiles(user_id) já garante que a identidade existe. Gatilho, FK, políticas, grants,
-- perfis e preferências existentes permanecem como estão.

CREATE OR REPLACE FUNCTION app_private.commercial_map_preferences_ensure_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Só a própria conta autenticada; qualquer outro caso segue para a RLS e a FK decidirem.
  IF v_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_uid THEN
    RETURN NEW;
  END IF;
  -- Linha mínima e neutra; nunca altera um perfil existente.
  INSERT INTO public.profiles (user_id, full_name)
  VALUES (v_uid, '')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION app_private.commercial_map_preferences_ensure_profile()
  FROM PUBLIC, anon, authenticated;
