import type { VocalCaptureDiagnostics, VocalSignalDiagnostics } from './churchVocal'

export type NoteName = string

export interface PitchDetection {
  frequency: number
  confidence: number
  rms: number
  timestamp: number
  processingTimeMs: number
}

export interface MusicalPitch extends PitchDetection {
  midi: number
  note: NoteName
  noteName: string
  octave: number
  theoreticalFrequency: number
  cents: number
  stable: boolean
}

export interface MelodyNote {
  timestamp: number
  midi: number
  note: NoteName
  noteName: string
  octave: number
  averageFrequency: number
  averageCents: number
  durationMs: number
  confidence: number
}

export interface KeyCandidate {
  tonic: string
  mode: 'major' | 'minor'
  label: string
  confidence: number
  correlation: number
}

export interface KeyEstimate {
  status: 'insufficient' | 'ambiguous' | 'estimated'
  primary: KeyCandidate | null
  alternatives: KeyCandidate[]
  ambiguityLabel?: string
  evidenceMs: number
  noteCount: number
}

export interface ProcessingMetrics {
  samplesProcessed: number
  framesProcessed: number
  averageProcessingMs: number
  maxProcessingMs: number
  averagePitchIntervalMs: number
}

export interface AudioDiagnostics extends ProcessingMetrics {
  vocalCapture?: VocalCaptureDiagnostics
  vocalSignal?: VocalSignalDiagnostics
  sampleRate: number
  frameSize: number
  hopSize: number
  nominalBufferSize: number
  pitchUpdateMs: number
  uiUpdateHz: number
  inputLatencyMs: number | null
  outputLatencyMs: number | null
  audioContextState: AudioContextState | 'unavailable'
  workletModuleUrl: string | null
  workletHttpStatus: number | null
  workletContentType: string | null
  workletReady: boolean
  workletFramesReceived: number
}

export interface TestSession {
  id: string
  startedAt: string
  endedAt: string
  scenario: TestScenario
  durationMs: number
  notes: MelodyNote[]
  averageNoteConfidence: number
  finalKey: KeyEstimate
  keyChanges: Array<{ timestamp: number; key: string; confidence: number }>
  metrics: ProcessingMetrics
  environment: {
    userAgent: string
    sampleRate: number
    frameSize: number
    hopSize: number
  }
}

export type TestScenario =
  | 'clean-quiet'
  | 'close-voice'
  | 'ambient-noise'
  | 'slightly-out-of-tune'
  | 'very-out-of-tune'
  | 'voice-keyboard'
  | 'voice-band'
  | 'church-reverb'
  | 'tempo-change'
  | 'mid-song-pause'
