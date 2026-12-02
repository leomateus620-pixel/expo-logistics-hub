-- Validate only the session identified by the caller's signed JWT.
-- The deadline is elapsed time from server-side session creation, across renewals.
CREATE OR REPLACE FUNCTION public.fenasoja_session_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $status$
  WITH session_deadline AS (
    SELECT least(s.created_at + interval '720 hours', s.not_after) AS expires_at
    FROM auth.sessions s
    WHERE s.user_id = auth.uid()
      AND s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  )
  SELECT jsonb_build_object(
    'remaining_ms',
    coalesce((
      SELECT greatest(0, floor(extract(epoch FROM (expires_at - statement_timestamp())) * 1000))
      FROM session_deadline
    ), 0)
  );
$status$;

REVOKE ALL ON FUNCTION public.fenasoja_session_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fenasoja_session_status() TO authenticated;
