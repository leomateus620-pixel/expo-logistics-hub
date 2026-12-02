-- Contagem de pendências por sessão no resumo da reunião, incluindo itens sem prazo.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS agenda_meeting_actions_pending_due_idx
  ON public.agenda_meeting_action_items (session_id, due_date)
  WHERE status NOT IN ('completed', 'dismissed');
--> statement-breakpoint
DO $verify_index$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index
    WHERE indexrelid = 'public.agenda_meeting_actions_pending_due_idx'::regclass
      AND indisvalid
      AND indisready
      AND pg_get_indexdef(indexrelid) =
        $index$CREATE INDEX agenda_meeting_actions_pending_due_idx ON public.agenda_meeting_action_items USING btree (session_id, due_date) WHERE (status <> ALL (ARRAY['completed'::text, 'dismissed'::text]))$index$
  ) THEN
    RAISE EXCEPTION 'Definição inesperada do índice agenda_meeting_actions_pending_due_idx';
  END IF;
END;
$verify_index$;
--> statement-breakpoint
SET LOCAL statement_timeout TO DEFAULT;
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
