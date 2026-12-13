DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at=1797149370282 AND hash='8f32b6533f28fc6a07b66b2827d55cb7c95d8d9abde147debe541de781509427'
  ) OR NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version='20261213063000'
      AND encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex')='d0174748bb937ad03360fb6b2d99a857683e153148835657b8863748bd896479'
  ) OR to_regprocedure('public.fenasoja_ai_scope(uuid)') IS NULL THEN
    RAISE EXCEPTION 'FENASOJA_AI_0048_REQUIRED';
  END IF;
END $check$;
NOTIFY pgrst, 'reload schema';