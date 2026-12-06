SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261206024500'));
SET LOCAL lock_timeout = '5s';
-- >>> canonical-begin 20261206024500
CREATE TABLE public.commercial_map_user_preferences (
  user_id uuid PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  quality text NOT NULL DEFAULT 'auto'
    CONSTRAINT commercial_map_user_preferences_quality_check
    CHECK (quality IN ('auto', 'fluidity', 'detail')),
  appearance text NOT NULL DEFAULT 'warm-natural'
    CONSTRAINT commercial_map_user_preferences_appearance_check
    CHECK (appearance IN ('warm-natural', 'classic')),
  rain_enabled boolean NOT NULL DEFAULT true,
  night_enabled boolean NOT NULL DEFAULT true,
  hydrology_enabled boolean NOT NULL DEFAULT true
);

REVOKE ALL ON public.commercial_map_user_preferences FROM authenticated, anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON public.commercial_map_user_preferences TO authenticated;

ALTER TABLE public.commercial_map_user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY commercial_map_user_preferences_select_own
  ON public.commercial_map_user_preferences
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY commercial_map_user_preferences_insert_own
  ON public.commercial_map_user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY commercial_map_user_preferences_update_own
  ON public.commercial_map_user_preferences
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

NOTIFY pgrst, 'reload schema';
-- <<< canonical-end 20261206024500

DO $verify_and_register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261206024500' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261206024500';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_grants text;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'commercial_map_user_preferences'
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED table';
  END IF;

  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'commercial_map_user_preferences') <> 6 THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED columns';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.commercial_map_user_preferences'::regclass
      AND contype = 'f'
      AND confrelid = 'public.profiles'::regclass
      AND pg_get_constraintdef(oid) = 'FOREIGN KEY (user_id) REFERENCES profiles(user_id) ON DELETE CASCADE'
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED user cascade';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.commercial_map_user_preferences'::regclass
      AND conname = 'commercial_map_user_preferences_quality_check'
      AND pg_get_constraintdef(oid) = 'CHECK ((quality = ANY (ARRAY[''auto''::text, ''fluidity''::text, ''detail''::text])))'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.commercial_map_user_preferences'::regclass
      AND conname = 'commercial_map_user_preferences_appearance_check'
      AND pg_get_constraintdef(oid) = 'CHECK ((appearance = ANY (ARRAY[''warm-natural''::text, ''classic''::text])))'
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED checks';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'commercial_map_user_preferences' AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED rls';
  END IF;

  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'commercial_map_user_preferences') <> 3
     OR EXISTS (
       SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'commercial_map_user_preferences'
         AND (cmd = 'DELETE' OR roles <> ARRAY['authenticated']::name[])
     ) THEN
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

  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261206024500', 'commercial_map_user_preferences', ARRAY[v_canonical]
  WHERE NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261206024500'
  );
END
$verify_and_register$;