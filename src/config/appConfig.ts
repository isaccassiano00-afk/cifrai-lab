export interface FeatureFlags {
  freeKeyEstimator: boolean
  songRecognition: boolean
  transpositionKey: boolean
  liveTracking: boolean
  reharmonizer: boolean
  harmonicDecipher: boolean
}

function envFlag(value: string | undefined, fallback = true): boolean {
  if (value === undefined || value === '') return fallback
  return value !== 'false' && value !== '0'
}

export const appConfig = {
  name: import.meta.env.VITE_APP_NAME?.trim() || 'CIFRAI LAB',
  adminAccessCode: import.meta.env.VITE_ADMIN_ACCESS_CODE?.trim() || '',
  features: {
    freeKeyEstimator: envFlag(import.meta.env.VITE_FEATURE_FREE_KEY_ESTIMATOR),
    songRecognition: envFlag(import.meta.env.VITE_FEATURE_SONG_RECOGNITION),
    transpositionKey: envFlag(import.meta.env.VITE_FEATURE_TRANSPOSITION_KEY),
    liveTracking: envFlag(import.meta.env.VITE_FEATURE_LIVE_TRACKING),
    reharmonizer: envFlag(import.meta.env.VITE_FEATURE_REHARMONIZER),
    harmonicDecipher: envFlag(import.meta.env.VITE_FEATURE_HARMONIC_DECIPHER),
  } satisfies FeatureFlags,
}
