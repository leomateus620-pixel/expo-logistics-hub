-- Daily delivery. Apply via the generated Drizzle migration, never both ledgers.
-- Private editorial bindings are provisioned separately after identity review.
CREATE TABLE fenasoja_ai_private.daily_bindings (
  actor uuid NOT NULL, org uuid NOT NULL,
  persona text NOT NULL CHECK (persona IN
    ('zelia','cleo','leonardo','fernanda','fabiano','djeison','roque','cassio','eduardo','tina')),
  external boolean NOT NULL DEFAULT false,
  PRIMARY KEY (actor,org), UNIQUE (org,persona),
  FOREIGN KEY (org,actor) REFERENCES public.org_members(org_id,user_id) ON DELETE CASCADE
);
-- The first confirmed frame survives the short delivery history, across organizations.
CREATE TABLE fenasoja_ai_private.daily_debut (
  actor uuid PRIMARY KEY, first_day date NOT NULL
);
CREATE TABLE fenasoja_ai_private.daily_deliveries (
  actor uuid NOT NULL, civil_day date NOT NULL,
  org uuid, session_id uuid NOT NULL,
  attempt_hash bytea NOT NULL, lease uuid NOT NULL, scope_hash bytea NOT NULL,
  expires_at timestamptz NOT NULL, authorized_at timestamptz, presented_at timestamptz,
  audio_at timestamptz, interrupted_at timestamptz,
  theme text, variant smallint, version smallint NOT NULL DEFAULT 1,
  PRIMARY KEY (actor,civil_day),
  CHECK (authorized_at IS NOT NULL OR
    (presented_at IS NULL AND audio_at IS NULL AND interrupted_at IS NULL)),
  CHECK (authorized_at IS NULL OR (theme IS NOT NULL AND variant IS NOT NULL))
);
CREATE INDEX daily_retention ON fenasoja_ai_private.daily_deliveries(civil_day);
REVOKE ALL ON fenasoja_ai_private.daily_bindings,fenasoja_ai_private.daily_debut,
  fenasoja_ai_private.daily_deliveries FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE fenasoja_ai_private.daily_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE fenasoja_ai_private.daily_debut ENABLE ROW LEVEL SECURITY;
ALTER TABLE fenasoja_ai_private.daily_deliveries ENABLE ROW LEVEL SECURITY;

-- A caller cannot update the tables, supply a recipient or date, or inspect another
-- user's state. The private helper runs after the public invoker has resolved RLS.
CREATE FUNCTION fenasoja_ai_private.daily_transition(
  _org uuid,_mode text,_attempt uuid,_lease uuid,_theme text,_variant integer,_scope_hash bytea
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='2s' AS $daily$
DECLARE
  u uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  t timestamptz;
  d date;
  a bytea := sha256(uuid_send(_attempt));
  fingerprint bytea;
  p fenasoja_ai_private.daily_bindings;
  r fenasoja_ai_private.daily_deliveries;
  history jsonb;
  previous timestamptz;
  first_time boolean;
  no constant jsonb := '{"ok":false}';
  yes constant jsonb := '{"ok":true}';
BEGIN
  IF u IS NULL OR sid IS NULL OR _scope_hash IS NULL
     OR coalesce((public.fenasoja_session_status()->>'remaining_ms')::numeric,0)<=0
     OR (_org IS NOT NULL AND NOT public.is_org_member(u,_org))
  THEN RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501'; END IF;
  IF _mode IS NULL OR _mode NOT IN
       ('reserve','consume','abandon','presented','audio','interrupted','check','manual')
     OR (_mode<>'manual' AND _attempt IS NULL)
     OR (_mode NOT IN ('manual','reserve') AND _lease IS NULL)
     OR (_mode='consume' AND (_theme IS NULL OR _theme NOT IN
       ('agenda','change','checklist','stock','progress','closing','invite','commercial','venue','summit','news','executive')
       OR _variant IS NULL OR _variant NOT BETWEEN 0 AND 15))
  THEN RAISE EXCEPTION 'AI_DAILY_INPUT' USING ERRCODE='22023'; END IF;

  -- Serialize only this actor. Re-read the clock after waiting for another session.
  PERFORM pg_advisory_xact_lock(hashtextextended('ai-daily:'||u,0));
  SELECT * INTO p FROM fenasoja_ai_private.daily_bindings WHERE actor=u AND org=_org FOR SHARE;
  fingerprint := sha256(_scope_hash || convert_to(jsonb_build_array(p.persona,p.external)::text,'UTF8'));
  t := clock_timestamp();
  d := (t AT TIME ZONE 'America/Sao_Paulo')::date;

  IF _mode='reserve' AND _lease IS NOT NULL THEN
    -- Preparing to consume an existing lease must not create a row on a new
    -- date or reclaim a slot after a different attempt expired.
    SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
      AND attempt_hash=a AND lease=_lease AND scope_hash=fingerprint
      AND expires_at>t AND authorized_at IS NULL;
    IF NOT FOUND THEN RETURN no; END IF;
  ELSIF _mode='reserve' THEN
    -- Retry of a live attempt returns the same lease without extending it. A takeover
    -- always issues a fresh nonce. A late consume cannot use an earlier reservation.
    INSERT INTO fenasoja_ai_private.daily_deliveries AS current_receipt
      (actor,civil_day,org,session_id,attempt_hash,lease,scope_hash,expires_at)
    VALUES (u,d,_org,sid,a,gen_random_uuid(),fingerprint,t+interval '30 seconds')
    ON CONFLICT (actor,civil_day) DO UPDATE SET
      org=excluded.org, session_id=excluded.session_id, attempt_hash=excluded.attempt_hash,
      lease=excluded.lease, scope_hash=excluded.scope_hash, expires_at=excluded.expires_at
    WHERE current_receipt.authorized_at IS NULL AND current_receipt.expires_at<=t
      AND current_receipt.attempt_hash<>a
    RETURNING * INTO r;
    IF NOT FOUND THEN
      SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
      WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
        AND attempt_hash=a AND scope_hash=fingerprint AND expires_at>t AND authorized_at IS NULL;
      IF NOT FOUND THEN RETURN no; END IF;
    ELSE
      DELETE FROM fenasoja_ai_private.daily_deliveries WHERE ctid IN (
        SELECT ctid FROM fenasoja_ai_private.daily_deliveries WHERE civil_day<d-34
        ORDER BY civil_day LIMIT 64 FOR UPDATE SKIP LOCKED
      );
    END IF;
  ELSIF _mode<>'manual' THEN
    SELECT * INTO r FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND civil_day=d AND org IS NOT DISTINCT FROM _org AND session_id=sid
      AND attempt_hash=a AND lease=_lease AND scope_hash=fingerprint FOR UPDATE;
    IF NOT FOUND THEN RETURN no; END IF;
    IF _mode='consume' THEN
      t := clock_timestamp();
      UPDATE fenasoja_ai_private.daily_deliveries
      SET authorized_at=t,theme=_theme,variant=_variant
      WHERE actor=u AND civil_day=(t AT TIME ZONE 'America/Sao_Paulo')::date
        AND lease=_lease AND authorized_at IS NULL AND expires_at>t;
      RETURN jsonb_build_object('ok',FOUND);
    END IF;
    IF _mode='abandon' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET expires_at=least(t,expires_at)
      WHERE actor=u AND civil_day=d AND authorized_at IS NULL;
      RETURN jsonb_build_object('ok',FOUND);
    END IF;
    IF r.authorized_at IS NULL THEN RETURN no; END IF;
    IF _mode='presented' THEN
      IF r.presented_at IS NULL THEN
        UPDATE fenasoja_ai_private.daily_deliveries SET presented_at=t WHERE actor=u AND civil_day=d;
        INSERT INTO fenasoja_ai_private.daily_debut(actor,first_day) VALUES (u,d)
        ON CONFLICT (actor) DO NOTHING;
      END IF;
      RETURN yes;
    ELSIF _mode='audio' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET audio_at=t WHERE actor=u AND civil_day=d AND audio_at IS NULL;
      RETURN yes;
    ELSIF _mode='interrupted' THEN
      UPDATE fenasoja_ai_private.daily_deliveries SET interrupted_at=t WHERE actor=u AND civil_day=d AND interrupted_at IS NULL;
      RETURN yes;
    END IF;
  END IF;

  -- Today's acknowledgement must not change the authenticated card during a check.
  first_time := _mode<>'manual' AND NOT EXISTS (
    SELECT FROM fenasoja_ai_private.daily_debut WHERE actor=u AND first_day<d
  );
  SELECT max(presented_at), coalesce(jsonb_agg(jsonb_build_object(
    'theme',theme,'variant',variant) ORDER BY civil_day DESC),'[]'::jsonb)
  INTO previous,history FROM (
    SELECT civil_day,presented_at,theme,variant FROM fenasoja_ai_private.daily_deliveries
    WHERE actor=u AND org IS NOT DISTINCT FROM _org AND civil_day BETWEEN d-34 AND d-1
      AND presented_at IS NOT NULL ORDER BY civil_day DESC LIMIT 7
  ) recent;
  RETURN jsonb_build_object('ok',true,'date',d,'lease',r.lease,'first',first_time,
    'persona',p.persona,'external',coalesce(p.external,false),'lastPresented',previous,'recent',history);
END $daily$;
REVOKE ALL ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION fenasoja_ai_private.daily_transition(uuid,text,uuid,uuid,text,integer,bytea) TO authenticated;

-- The same RLS-restricted scope as an ordinary turn, including live session checks.
-- A missing membership is denied. An explicitly unscoped session gets no binding.
CREATE FUNCTION public.fenasoja_ai_daily(
  _org uuid,_mode text,_attempt uuid DEFAULT NULL,_lease uuid DEFAULT NULL,
  _theme text DEFAULT NULL,_variant integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $daily$
DECLARE scope jsonb := public.fenasoja_ai_scope(_org);
BEGIN
  IF _org IS NOT NULL AND scope IS NULL THEN
    RAISE EXCEPTION 'AI_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN fenasoja_ai_private.daily_transition(_org,_mode,_attempt,_lease,_theme,_variant,
    sha256(convert_to(coalesce(scope::text,'null'),'UTF8')));
END $daily$;
REVOKE ALL ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer) TO authenticated;
