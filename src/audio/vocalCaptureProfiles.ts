import type { CaptureProcessing, VocalCaptureProfile } from '../types/churchVocal'

export const VOCAL_CAPTURE_PROFILES: Record<VocalCaptureProfile, CaptureProcessing> = {
  VOICE_RAW: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  VOICE_PROCESSED: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  // Conservative control condition, not a church-calibrated DSP preset.
  CHURCH_VOCAL: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
}

export function vocalCaptureConstraints(profile: VocalCaptureProfile, overrides: Partial<CaptureProcessing> = {}): MediaStreamConstraints {
  const requested = { ...VOCAL_CAPTURE_PROFILES[profile], ...overrides }
  return { audio: { channelCount: { ideal: 1 }, echoCancellation: { ideal: requested.echoCancellation }, noiseSuppression: { ideal: requested.noiseSuppression }, autoGainControl: { ideal: requested.autoGainControl } }, video: false }
}

export function processingSettings(settings: MediaTrackSettings | MediaTrackSupportedConstraints): Partial<CaptureProcessing> {
  const result: Partial<CaptureProcessing> = {}
  for (const name of ['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const) if (typeof settings[name] === 'boolean') result[name] = settings[name]
  return result
}
