/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string
  readonly VITE_ADMIN_ACCESS_CODE?: string
  readonly VITE_FEATURE_FREE_KEY_ESTIMATOR?: string
  readonly VITE_FEATURE_SONG_RECOGNITION?: string
  readonly VITE_FEATURE_TRANSPOSITION_KEY?: string
  readonly VITE_FEATURE_LIVE_TRACKING?: string
  readonly VITE_FEATURE_REHARMONIZER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
/// <reference types="vite-plugin-pwa/client" />
