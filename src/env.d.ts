/// <reference types="vite/client" />

/** Версия и номер сборки, vite.config.ts. */
declare const __VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** «1» — боевая реклама, только в сборке для магазина. */
  readonly VITE_LIVE_ADS?: string;
}
