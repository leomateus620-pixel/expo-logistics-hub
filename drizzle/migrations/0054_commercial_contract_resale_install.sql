DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at=1797449811655 AND hash='068f5c097bb7bc00dd9743929dc55322d67261325e22f7ac5237f1b89ad1e604'
  ) OR to_regprocedure('public.contract_signed_space_sale(public.commercial_lots)') IS NULL THEN
    RAISE EXCEPTION 'COMMERCIAL_0053_REQUIRED';
  END IF;
END $check$;
NOTIFY pgrst, 'reload schema';