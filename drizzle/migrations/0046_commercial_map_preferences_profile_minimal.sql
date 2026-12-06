SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261206030000'));
SET LOCAL lock_timeout = '5s';
-- >>> canonical-begin 20261206030000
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
-- <<< canonical-end 20261206030000

DO $verify_and_register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261206030000' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261206030000';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_src text;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));

  SELECT p.prosrc INTO v_src FROM pg_proc p
  WHERE p.oid = 'app_private.commercial_map_preferences_ensure_profile()'::regprocedure
    AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""'];
  IF v_src IS NULL THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED function definition';
  END IF;
  IF v_src ~* 'auth\.users|raw_user_meta_data|\mUPDATE\M'
     OR v_src !~ 'NEW\.user_id IS DISTINCT FROM v_uid'
     OR v_src !~ 'ON CONFLICT \(user_id\) DO NOTHING' THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED function body';
  END IF;
  IF has_function_privilege('anon', 'app_private.commercial_map_preferences_ensure_profile()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'app_private.commercial_map_preferences_ensure_profile()', 'EXECUTE') THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED function privileges';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    WHERE t.tgrelid = 'public.commercial_map_user_preferences'::regclass
      AND t.tgname = 'commercial_map_preferences_ensure_profile'
      AND NOT t.tgisinternal AND t.tgenabled = 'O'
      AND t.tgfoid = 'app_private.commercial_map_preferences_ensure_profile()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED trigger';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.oid = 'public.commercial_map_user_preferences'::regclass AND c.relrowsecurity
  ) OR (SELECT count(*) FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'commercial_map_user_preferences') <> 3 THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED rls';
  END IF;

  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261206030000', 'commercial_map_preferences_profile_minimal', ARRAY[v_canonical]
  WHERE NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261206030000'
  );
END
$verify_and_register$;