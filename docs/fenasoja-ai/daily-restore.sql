-- Restore daily reception after checking hashes. Preserve daily receipts, bindings, conversations and both ledgers.
BEGIN;
GRANT EXECUTE ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_month(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_agenda(uuid,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_tasks(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily_sales(uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
