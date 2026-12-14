/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_SUPABASE_PROJECT_ID: string;
  readonly VITE_APP_VERSION: string;
  readonly VITE_GIT_COMMIT: string;
  readonly VITE_COMMERCIAL_MAP_DIAGNOSTICS?: string;
}
