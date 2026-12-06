// Runs only in an in-memory PostgreSQL instance. PGLITE_MODULE can point to a
// temporary installation of @electric-sql/pglite. No server URL or credentials.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const migration = name => readFile(new URL('../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8');

try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE ROLE authenticator;
    CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA app_private;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb);
    CREATE TABLE public.profiles (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, full_name text NOT NULL);
    CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid, created_at timestamptz, not_after timestamptz);
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
      $$ SELECT current_setting('request.jwt.claims', true)::jsonb $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
    GRANT USAGE ON SCHEMA auth, storage TO authenticated;
    CREATE TABLE storage.objects (bucket_id text);
    INSERT INTO storage.objects VALUES ('map-contracts'),('commercial-sale-logos'),('map-references'),('other');
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT ON storage.objects TO authenticated;
    CREATE POLICY fixture ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK (true);
  `);
  await db.exec(await migration('20261202203000_fenasoja_session_status'));
  await db.exec(await migration('20261206023500_fenasoja_session_gate'));
  // Use one statement timestamp per test. Values are relative to that instant,
  // so the exact millisecond boundary is deterministic without changing a clock.
  for (const scenario of [
    { label: 'one millisecond before 720 hours', delta: 1, live: true },
    { label: 'at 720 hours', delta: 0 },
    { label: 'one millisecond after 720 hours', delta: -1 },
    { label: 'renewed JWT for an expired session', delta: -5, renew: true },
    { label: 'earlier native deadline', delta: 5000, native: true },
    { label: 'revoked session', delta: 5000, revoked: true },
    { label: 'another account', delta: 5000, different: true },
  ]) {
    const { delta, native, revoked, different, renew } = scenario;
    await db.exec(`DO $test$
      DECLARE account uuid := gen_random_uuid(); sid uuid := gen_random_uuid(); result bigint;
        blocked boolean := false; visible integer; write_denied boolean := false;
      BEGIN
        TRUNCATE auth.sessions;
        INSERT INTO auth.sessions VALUES (sid, account, statement_timestamp() - interval '720 hours' + ${delta} * interval '1 millisecond',
          ${native ? "statement_timestamp() - interval '1 second'" : 'NULL'});
        ${revoked ? 'DELETE FROM auth.sessions;' : ''}
        PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', ${different ? 'gen_random_uuid()' : 'account'},
          'session_id', sid, 'iat', extract(epoch FROM now()) + ${renew ? 86400 : 0})::text, true);
        PERFORM set_config('request.path','/map_entities',true);
        SET LOCAL ROLE authenticated;
        result := (public.fenasoja_session_status()->>'remaining_ms')::bigint;
        BEGIN PERFORM public.fenasoja_session_gate(); EXCEPTION WHEN SQLSTATE 'PT401' THEN
          IF SQLERRM <> 'FENASOJA_SESSION_ENDED' THEN RAISE; END IF;
          blocked := true;
        END;
        SELECT count(*) INTO visible FROM storage.objects;
        BEGIN INSERT INTO storage.objects VALUES ('map-contracts'); EXCEPTION WHEN insufficient_privilege THEN write_denied := true; END;
        IF result <> ${scenario.live ? delta : 0} OR blocked <> ${!scenario.live}
           OR visible <> ${scenario.live ? 4 : 1} OR write_denied <> ${!scenario.live} THEN
          RAISE EXCEPTION 'guard mismatch';
        END IF;
        RESET ROLE;
        IF NOT write_denied THEN DELETE FROM storage.objects WHERE ctid=(SELECT max(ctid) FROM storage.objects WHERE bucket_id='map-contracts'); END IF;
      END $test$;`);
    console.log('PASS', scenario.label);
  }
  const rows = await db.query("SELECT has_function_privilege('anon','public.fenasoja_session_status()','EXECUTE') AS can_inspect");
  assert.equal(rows.rows[0].can_inspect, false);
  console.log('PASS anonymous privileges');
  await db.exec(await migration('20261206024500_commercial_map_user_preferences'));
  await db.exec(await migration('20261206025500_commercial_map_preferences_profile_anchor'));
  await db.exec(await migration('20261206030000_commercial_map_preferences_profile_minimal'));
  await db.exec(`
    DO $prefs$
    DECLARE a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); denied boolean := false; rows_seen int;
    BEGIN
      INSERT INTO auth.users VALUES (a,'{"full_name":"Synthetic"}'),(b,'{}');
      PERFORM set_config('request.jwt.claims',json_build_object('sub',a)::text,true);
      SET LOCAL ROLE authenticated;
      INSERT INTO public.commercial_map_user_preferences(quality,rain_enabled) VALUES ('fluidity',false);
      INSERT INTO public.commercial_map_user_preferences(quality) VALUES ('detail')
        ON CONFLICT(user_id) DO UPDATE SET quality=excluded.quality;
      IF NOT EXISTS (SELECT 1 FROM public.commercial_map_user_preferences WHERE quality='detail' AND NOT rain_enabled AND night_enabled AND hydrology_enabled) THEN
        RAISE EXCEPTION 'own preferences were lost';
      END IF;
      BEGIN INSERT INTO public.commercial_map_user_preferences(user_id) VALUES(b);
        EXCEPTION WHEN insufficient_privilege THEN denied := true;
      END;
      IF NOT denied THEN RAISE EXCEPTION 'foreign preference accepted'; END IF;
      PERFORM set_config('request.jwt.claims',json_build_object('sub',b)::text,true);
      SELECT count(*) INTO rows_seen FROM public.commercial_map_user_preferences;
      IF rows_seen <> 0 THEN RAISE EXCEPTION 'foreign preference visible'; END IF;
      UPDATE public.commercial_map_user_preferences SET rain_enabled=true WHERE user_id=a;
      IF FOUND THEN RAISE EXCEPTION 'foreign preference updated'; END IF;
      RESET ROLE;
      IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id=b OR full_name <> '') THEN RAISE EXCEPTION 'unexpected public profile data'; END IF;
      DELETE FROM auth.users WHERE id=a;
      IF EXISTS (SELECT 1 FROM public.commercial_map_user_preferences WHERE user_id=a) THEN RAISE EXCEPTION 'orphaned preference'; END IF;
    END $prefs$;
  `);
  console.log('PASS preference defaults, own upsert, account isolation, minimal profile and cascade');
} finally { await db.close(); }
