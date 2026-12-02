CREATE TABLE app_private.park_qr_codes (
  code uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  CONSTRAINT park_qr_lifetime CHECK (expires_at = issued_at + interval '2880 hours')
);

CREATE UNIQUE INDEX park_qr_one_current ON app_private.park_qr_codes(is_current) WHERE is_current;
ALTER TABLE app_private.park_qr_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.park_qr_codes FROM PUBLIC,anon,authenticated;

-- Issue the first QR with the release. Reading the dialog never creates a code.
INSERT INTO app_private.park_qr_codes(issued_at,expires_at)
SELECT statement_timestamp(),statement_timestamp()+interval '2880 hours'
WHERE EXISTS (SELECT FROM app_private.park_active_scopes);

CREATE FUNCTION app_private.park_qr_require_manager() RETURNS void
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE org uuid;
BEGIN
  SELECT p.org_id INTO org FROM app_private.park_publication a JOIN public.map_projects p ON p.id=a.project_id
  WHERE a.singleton;
  IF org IS NULL THEN RAISE EXCEPTION 'PUBLIC_MAP_FORBIDDEN' USING ERRCODE='42501'; END IF;
  PERFORM public.public_map_require_manager(org);
END $$;

CREATE FUNCTION app_private.park_qr_status() RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object('code',replace(code::text,'-',''), 'issuedAt',issued_at,
    'expiresAt',expires_at,'active',expires_at>statement_timestamp())
  FROM app_private.park_qr_codes WHERE is_current
$$;

CREATE FUNCTION public.park_qr_current() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM app_private.park_qr_require_manager();
  RETURN app_private.park_qr_status();
END $$;

CREATE FUNCTION public.park_qr_issue(_previous uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE previous app_private.park_qr_codes; issued timestamptz;
BEGIN
  PERFORM app_private.park_qr_require_manager();
  -- Serialize on the same singleton even when there is no current code.
  PERFORM 1 FROM app_private.park_publication WHERE singleton AND active FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT FROM app_private.park_active_scopes) THEN
    RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501';
  END IF;

  SELECT * INTO previous FROM app_private.park_qr_codes WHERE is_current;
  issued := clock_timestamp();
  IF previous.code IS DISTINCT FROM _previous OR previous.expires_at>issued THEN
    RETURN app_private.park_qr_status();
  END IF;

  UPDATE app_private.park_qr_codes SET is_current=false WHERE is_current;
  INSERT INTO app_private.park_qr_codes(issued_at,expires_at) VALUES (issued,issued+interval '2880 hours');
  RETURN app_private.park_qr_status();
END $$;

-- PostgREST POST only. The public shell can only navigate to the canonical park
-- when the server returns active. Unknown identifiers never redirect.
CREATE FUNCTION public.public_park_qr_resolve(_code text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN q.expires_at<=statement_timestamp() OR NOT q.is_current THEN 'expired'
    WHEN EXISTS (SELECT FROM app_private.park_active_scopes) THEN 'active' ELSE 'unavailable' END
  FROM app_private.park_qr_codes q
  WHERE q.code=CASE WHEN _code ~ '^[a-f0-9]{32}$' THEN _code::uuid END
$$;

REVOKE ALL ON FUNCTION app_private.park_qr_require_manager(),app_private.park_qr_status() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.park_qr_current(),public.park_qr_issue(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.public_park_qr_resolve(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.park_qr_current(),public.park_qr_issue(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.public_park_qr_resolve(text) TO anon,authenticated;
