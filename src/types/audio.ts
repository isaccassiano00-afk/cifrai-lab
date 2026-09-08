import type { AudioDiagnostics, KeyEstimate, MelodyNote, MusicalPitch } from './music'

export type EngineStatus = 'idle' | 'requesting' | 'listening' | 'paused' | 'error'

export interface AnalysisSnapshot {
  status: EngineStatus
  currentPitch: MusicalPitch | null
  signalRms: number
  signalSufficient: boolean
  recentNotes: MelodyNote[]
  keyEstimate: KeyEstimate
  diagnostics: AudioDiagnostics
  rejectedMelodyEvents?: Array<{ timestamp: number; durationMs: number; midi: number; note: string; reason: string }>
  error: string | null
}

export type AnalysisListener = (snapshot: AnalysisSnapshot) => void
