-- Disable only daily reception. Preserve daily receipts, bindings, conversations and both ledgers.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.fenasoja_ai_daily_sales(uuid) FROM authenticated,anon,PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fenasoja_ai_daily_tasks(uuid,uuid) FROM authenticated,anon,PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fenasoja_ai_daily_agenda(uuid,timestamptz) FROM authenticated,anon,PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fenasoja_ai_daily_month(uuid) FROM authenticated,anon,PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) FROM authenticated,anon,PUBLIC;
REVOKE EXECUTE ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) FROM authenticated,anon,PUBLIC;
NOTIFY pgrst, 'reload schema';
COMMIT;
