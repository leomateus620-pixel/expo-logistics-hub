DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at=1797316817032 AND hash='7a5d8e2b55ecf014757ef5f9edfffd8666e415f360a1f4ff3b79b97c06c6a397'
  ) OR NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version='20261215070000'
      AND encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex')='02ca306ebc21fdf4feb3ce1cb766f1d905ac82d8a992b4f816b3777162fc864d'
  ) OR to_regprocedure('public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer)') IS NULL THEN
    RAISE EXCEPTION 'FENASOJA_AI_0050_REQUIRED';
  END IF;
END $check$;
NOTIFY pgrst, 'reload schema';