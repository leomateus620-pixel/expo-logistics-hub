-- Rollback da barreira de vigência da sessão (migração 20261206023500 / Drizzle 0043).
-- Aplicar como nova migração versionada. O passo 1 sozinho já desliga a barreira das requisições
-- de dados; o passo 2 desliga a condição dos arquivos privados do mapa.
-- public.fenasoja_session_status() não é tocada.

-- 1) Desliga o pre-request do PostgREST.
ALTER ROLE authenticator RESET pgrst.db_pre_request;
NOTIFY pgrst, 'reload config';

-- 2) Remove a condição adicional dos buckets privados do mapa.
DROP POLICY IF EXISTS fenasoja_session_live_map_buckets ON storage.objects;

-- 3) Opcional, somente depois do passo 1 estar em vigor.
DROP FUNCTION IF EXISTS public.fenasoja_session_gate();
NOTIFY pgrst, 'reload schema';
