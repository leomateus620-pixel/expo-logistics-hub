SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261206025500'));
SET LOCAL lock_timeout = '5s';
-- >>> canonical-begin 20261206025500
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
-- <<< canonical-end 20261206025500

DO $verify_and_register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261206025500' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261206025500';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_grants text;
  v_profiles_before bigint;
  v_prefs_before bigint;
  v_profiles_mid bigint;
  v_probe uuid;
  v_other uuid;
  v_cross text := 'not-run';
  v_own bigint;
  v_quality text;
  v_other_profile boolean;
  v_name_ok boolean;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));

  -- Estrutura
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
    SELECT 1 FROM pg_proc p
    WHERE p.oid = 'app_private.commercial_map_preferences_ensure_profile()'::regprocedure
      AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""']
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED function definition';
  END IF;
  IF has_function_privilege('anon', 'app_private.commercial_map_preferences_ensure_profile()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'app_private.commercial_map_preferences_ensure_profile()', 'EXECUTE') THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED function privileges';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.commercial_map_user_preferences'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) = 'FOREIGN KEY (user_id) REFERENCES profiles(user_id) ON DELETE CASCADE'
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED fk';
  END IF;
  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'commercial_map_user_preferences') <> 3
     OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles') <> 3 THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED policies';
  END IF;
  SELECT string_agg(privilege_type, ',' ORDER BY privilege_type) INTO v_grants
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public' AND table_name = 'commercial_map_user_preferences'
    AND grantee = 'authenticated';
  IF v_grants IS DISTINCT FROM 'INSERT,SELECT,UPDATE' THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED authenticated grants: %', v_grants;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND table_name = 'commercial_map_user_preferences'
      AND grantee IN ('anon', 'PUBLIC')
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED anonymous grants';
  END IF;

  -- Autoteste em subtransação sempre desfeita: nenhuma linha permanece.
  SELECT count(*) INTO v_profiles_before FROM public.profiles;
  SELECT count(*) INTO v_prefs_before FROM public.commercial_map_user_preferences;
  SELECT u.id INTO v_probe FROM auth.users u
  WHERE u.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)
  ORDER BY u.id LIMIT 1;
  SELECT u.id INTO v_other FROM auth.users u
  WHERE u.deleted_at IS NULL AND u.id <> v_probe
    AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)
  ORDER BY u.id LIMIT 1;

  IF v_probe IS NOT NULL THEN
    v_other := coalesce(v_other, gen_random_uuid());
    BEGIN
      PERFORM set_config('request.jwt.claims',
        json_build_object('sub', v_probe, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', v_probe::text, true);
      SET LOCAL ROLE authenticated;

      -- Outra identidade: precisa ser recusada e não pode gerar perfil.
      BEGIN
        INSERT INTO public.commercial_map_user_preferences (user_id) VALUES (v_other);
        v_cross := 'allowed';
      EXCEPTION
        WHEN insufficient_privilege THEN v_cross := 'rls';
        WHEN foreign_key_violation THEN v_cross := 'fk';
      END;

      -- Própria identidade: mesmo upsert da API, duas vezes (idempotência).
      INSERT INTO public.commercial_map_user_preferences DEFAULT VALUES
        ON CONFLICT (user_id) DO UPDATE SET quality = excluded.quality;
      INSERT INTO public.commercial_map_user_preferences (quality) VALUES ('detail')
        ON CONFLICT (user_id) DO UPDATE SET quality = excluded.quality;
      SELECT count(*), max(quality) INTO v_own, v_quality
      FROM public.commercial_map_user_preferences;

      RESET ROLE;
      SELECT count(*) INTO v_profiles_mid FROM public.profiles;
      SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_other) INTO v_other_profile;
      SELECT EXISTS (
        SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.user_id
        WHERE p.user_id = v_probe
          AND p.full_name = coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), '')
      ) INTO v_name_ok;

      RAISE EXCEPTION USING ERRCODE = 'P0999', MESSAGE = 'SELFTEST_ROLLBACK';
    EXCEPTION WHEN SQLSTATE 'P0999' THEN
      NULL;
    END;

    IF v_cross <> 'rls' OR v_own <> 1 OR v_quality <> 'detail'
       OR v_profiles_mid <> v_profiles_before + 1 OR v_other_profile OR NOT v_name_ok THEN
      RAISE EXCEPTION 'SELFTEST_FAILED cross=% own=% quality=% profiles=%/% other=% name=%',
        v_cross, v_own, v_quality, v_profiles_mid, v_profiles_before, v_other_profile, v_name_ok;
    END IF;
  END IF;

  IF (SELECT count(*) FROM public.profiles) <> v_profiles_before
     OR (SELECT count(*) FROM public.commercial_map_user_preferences) <> v_prefs_before
     OR current_user = 'authenticated' THEN
    RAISE EXCEPTION 'SELFTEST_NOT_ROLLED_BACK';
  END IF;

  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261206025500', 'commercial_map_preferences_profile_anchor', ARRAY[v_canonical]
  WHERE NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261206025500'
  );
END
$verify_and_register$;