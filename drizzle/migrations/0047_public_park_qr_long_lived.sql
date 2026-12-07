DO $deploy$
DECLARE
  source constant text := $src$-- Parque Completo: QR Code de longa duração para material impresso.
-- Válido durante todo o dia 15/05/2028 (horário de Brasília). O código anterior
-- continua válido até o próprio prazo; nenhuma emissão o substitui antes disso.
ALTER TABLE app_private.park_qr_codes DROP CONSTRAINT park_qr_lifetime;
ALTER TABLE app_private.park_qr_codes ADD CONSTRAINT park_qr_lifetime CHECK (expires_at > issued_at);

DO $$
DECLARE deadline constant timestamptz := timestamptz '2028-05-16 00:00:00-03';
BEGIN
  PERFORM 1 FROM app_private.park_publication WHERE singleton AND active FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF EXISTS (SELECT FROM app_private.park_qr_codes WHERE is_current AND expires_at >= deadline) THEN RETURN; END IF;
  UPDATE app_private.park_qr_codes SET is_current=false WHERE is_current;
  INSERT INTO app_private.park_qr_codes(issued_at,expires_at) VALUES (statement_timestamp(), deadline);
END $$;

-- A validade de cada código depende só do próprio prazo; is_current indica apenas
-- o código exibido à Gestão. Aceita o identificador em maiúsculas.
CREATE OR REPLACE FUNCTION public.public_park_qr_resolve(_code text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN q.expires_at<=statement_timestamp() THEN 'expired'
    WHEN EXISTS (SELECT FROM app_private.park_active_scopes) THEN 'active' ELSE 'unavailable' END
  FROM app_private.park_qr_codes q
  WHERE q.code=CASE WHEN lower(_code) ~ '^[a-f0-9]{32}$' THEN lower(_code)::uuid END
$$;

REVOKE ALL ON FUNCTION public.public_park_qr_resolve(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_qr_resolve(text) TO anon,authenticated;
$src$;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-public-park-20261207153000',0));
  IF EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version='20261207153000') THEN
    RETURN;
  END IF;
  IF encode(sha256(convert_to(source,'UTF8')),'hex') <> 'a9ac03ea8f91bdcbdd72c8684f4d52b9742860958e85cfa696dc1fa067578bb5' THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH %', encode(sha256(convert_to(source,'UTF8')),'hex');
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
  VALUES ('20261207153000','public_park_qr_long_lived',ARRAY[source]);
END $deploy$;