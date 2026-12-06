CREATE TABLE public.commercial_map_user_preferences (
  user_id uuid PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  quality text NOT NULL DEFAULT 'auto'
    CONSTRAINT commercial_map_user_preferences_quality_check
    CHECK (quality IN ('auto', 'fluidity', 'detail')),
  appearance text NOT NULL DEFAULT 'warm-natural'
    CONSTRAINT commercial_map_user_preferences_appearance_check
    CHECK (appearance IN ('warm-natural', 'classic')),
  rain_enabled boolean NOT NULL DEFAULT true,
  night_enabled boolean NOT NULL DEFAULT true,
  hydrology_enabled boolean NOT NULL DEFAULT true
);

REVOKE ALL ON public.commercial_map_user_preferences FROM authenticated, anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON public.commercial_map_user_preferences TO authenticated;

ALTER TABLE public.commercial_map_user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY commercial_map_user_preferences_select_own
  ON public.commercial_map_user_preferences
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY commercial_map_user_preferences_insert_own
  ON public.commercial_map_user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY commercial_map_user_preferences_update_own
  ON public.commercial_map_user_preferences
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

NOTIFY pgrst, 'reload schema';
