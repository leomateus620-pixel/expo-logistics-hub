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
