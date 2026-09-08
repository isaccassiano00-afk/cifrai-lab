export type VocalCaptureProfile = 'VOICE_RAW' | 'VOICE_PROCESSED' | 'CHURCH_VOCAL'
export interface CaptureProcessing { echoCancellation: boolean; noiseSuppression: boolean; autoGainControl: boolean }
export interface VocalCaptureDiagnostics {
  profile: VocalCaptureProfile
  requested: CaptureProcessing
  actual: Partial<CaptureProcessing>
  supported: Partial<CaptureProcessing>
}
export interface VocalSignalDiagnostics {
  rms: number
  noiseFloorRms: number | null
  clippingRatio: number
  peak: number
  vad: 'periodic-candidate' | 'unvoiced-or-noise' | 'uncertain'
  rawFrequency: number | null
  rawConfidence: number
  stabilizedNote: string | null
  accepted: boolean
  rejectionReason: 'noise-or-unvoiced' | 'low-confidence' | 'hysteresis-pending' | null
}
