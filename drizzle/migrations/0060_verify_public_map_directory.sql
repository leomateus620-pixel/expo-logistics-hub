-- Verificação da 0059_public_map_directory. Somente leitura de catálogo: sem DDL e sem DML.
DO $verify$
BEGIN
  IF to_regprocedure('public.public_map_directory()') IS NULL THEN
    RAISE EXCEPTION 'public.public_map_directory() ausente';
  END IF;
  IF NOT has_function_privilege('anon', 'public.public_map_directory()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.public_map_directory()', 'EXECUTE') THEN
    RAISE EXCEPTION 'public.public_map_directory(): EXECUTE ausente para anon ou authenticated';
  END IF;
END $verify$;