SELECT pg_advisory_xact_lock(hashtext('supabase_migration_20261206023500'));
SET LOCAL lock_timeout = '5s';
-- >>> canonical-begin 20261206023500
-- Barreira de vigência da sessão no servidor (Fenasoja Log).
-- Idempotente e aditiva. Cria public.fenasoja_session_gate() como pre-request do PostgREST e uma
-- política RESTRITIVA em storage.objects para os buckets privados do mapa. Não altera grants de
-- tabelas, RPCs de negócio, políticas existentes nem dados. anon e service_role passam direto.

CREATE OR REPLACE FUNCTION public.fenasoja_session_gate()
RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  -- Só requisições do papel authenticated são verificadas; anon, service_role e demais seguem.
  IF current_user <> 'authenticated' THEN
    RETURN;
  END IF;
  -- A própria RPC de saldo responde (zero quando vencida) para o cliente já publicado.
  IF current_setting('request.path', true) = '/rpc/fenasoja_session_status' THEN
    RETURN;
  END IF;
  IF coalesce((public.fenasoja_session_status() ->> 'remaining_ms')::numeric, 0) > 0 THEN
    RETURN;
  END IF;
  RAISE SQLSTATE 'PT401' USING
    MESSAGE = 'FENASOJA_SESSION_ENDED',
    DETAIL = 'A sessão atingiu o limite de vigência no servidor.',
    HINT = 'Entre novamente para continuar.';
END
$fn$;

REVOKE ALL ON FUNCTION public.fenasoja_session_gate() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fenasoja_session_gate() TO anon, authenticated, service_role;

-- Pre-request do PostgREST: nunca sobrescreve outro hook já configurado.
DO $hook$
DECLARE v_current text;
BEGIN
  SELECT string_agg(substr(c, strpos(c, '=') + 1), ',') INTO v_current
  FROM pg_db_role_setting s, unnest(s.setconfig) c
  WHERE s.setrole = 'authenticator'::regrole AND c LIKE 'pgrst.db_pre_request=%';
  IF v_current IS NULL THEN
    EXECUTE 'ALTER ROLE authenticator SET pgrst.db_pre_request = ''public.fenasoja_session_gate''';
  ELSIF v_current <> 'public.fenasoja_session_gate' THEN
    RAISE EXCEPTION 'PRE_REQUEST_ALREADY_SET %', v_current;
  END IF;
END
$hook$;

-- Storage privado do mapa: condição adicional restritiva, avaliada uma vez por statement.
DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'fenasoja_session_live_map_buckets') THEN
    CREATE POLICY fenasoja_session_live_map_buckets ON storage.objects
      AS RESTRICTIVE FOR ALL TO authenticated
      USING (
        (bucket_id IN ('map-contracts', 'map-references', 'commercial-sale-logos')) IS NOT TRUE
        OR (SELECT coalesce((public.fenasoja_session_status() ->> 'remaining_ms')::numeric, 0) > 0)
      )
      WITH CHECK (
        (bucket_id IN ('map-contracts', 'map-references', 'commercial-sale-logos')) IS NOT TRUE
        OR (SELECT coalesce((public.fenasoja_session_status() ->> 'remaining_ms')::numeric, 0) > 0)
      );
  END IF;
END
$policy$;

NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
-- <<< canonical-end 20261206023500

-- Autoteste na mesma transação: qualquer falha desfaz tudo, inclusive o hook.
DO $selftest$
DECLARE
  v_state text; v_msg text;
  v_fake text := json_build_object('role', 'authenticated', 'sub', gen_random_uuid(), 'session_id', gen_random_uuid())::text;
  v_live text;
BEGIN
  SELECT json_build_object('role', 'authenticated', 'sub', s.user_id, 'session_id', s.id)::text INTO v_live
  FROM auth.sessions s
  WHERE least(s.created_at + interval '720 hours', s.not_after) > now() + interval '1 hour'
  LIMIT 1;

  PERFORM set_config('request.path', '/guests', true);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  SET LOCAL ROLE anon;
  PERFORM public.fenasoja_session_gate();
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  SET LOCAL ROLE service_role;
  PERFORM public.fenasoja_session_gate();
  RESET ROLE;

  PERFORM set_config('request.jwt.claims', v_fake, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.fenasoja_session_gate();
    v_state := 'PASSED';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
  END;
  RESET ROLE;
  IF v_state IS DISTINCT FROM 'PT401' OR v_msg IS DISTINCT FROM 'FENASOJA_SESSION_ENDED' THEN
    RAISE EXCEPTION 'SELFTEST_FAILED ended-session state=% msg=%', v_state, v_msg;
  END IF;

  PERFORM set_config('request.path', '/rpc/fenasoja_session_status', true);
  SET LOCAL ROLE authenticated;
  PERFORM public.fenasoja_session_gate();
  IF (public.fenasoja_session_status() ->> 'remaining_ms')::numeric <> 0 THEN
    RESET ROLE;
    RAISE EXCEPTION 'SELFTEST_FAILED status-rpc';
  END IF;
  RESET ROLE;

  IF v_live IS NOT NULL THEN
    PERFORM set_config('request.path', '/guests', true);
    PERFORM set_config('request.jwt.claims', v_live, true);
    SET LOCAL ROLE authenticated;
    PERFORM public.fenasoja_session_gate();
    RESET ROLE;
  END IF;
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.path', '', true);
END
$selftest$;

DO $register$
DECLARE
  v_query text := current_query();
  v_begin constant text := '-- >>> canonical-' || 'begin 20261206023500' || E'\n';
  v_end constant text := '-- <<< canonical-' || 'end 20261206023500';
  v_from integer := strpos(v_query, v_begin);
  v_to integer := strpos(v_query, v_end);
  v_canonical text;
  v_fn constant regprocedure := 'public.fenasoja_session_gate()'::regprocedure;
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_UNAVAILABLE';
  END IF;
  v_canonical := substr(v_query, v_from + length(v_begin), v_to - v_from - length(v_begin));
  IF length(v_canonical) < 1500 OR strpos(v_canonical, 'fenasoja_session_gate') = 0 THEN
    RAISE EXCEPTION 'CANONICAL_SOURCE_INCOMPLETE';
  END IF;
  IF NOT has_function_privilege('anon', v_fn, 'EXECUTE')
     OR NOT has_function_privilege('authenticated', v_fn, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_fn, 'EXECUTE') THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED grants';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_db_role_setting s, unnest(s.setconfig) c
                 WHERE s.setrole = 'authenticator'::regrole
                   AND c = 'pgrst.db_pre_request=public.fenasoja_session_gate') THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED hook';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'fenasoja_session_live_map_buckets' AND permissive = 'RESTRICTIVE'
                 AND roles = ARRAY['authenticated']::name[]) THEN
    RAISE EXCEPTION 'POSTCONDITION_FAILED policy';
  END IF;
  INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
  SELECT '20261206023500', 'fenasoja_session_gate', ARRAY[v_canonical]
  WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261206023500');
END $register$;