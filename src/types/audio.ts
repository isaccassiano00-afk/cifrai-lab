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
  error: string | null
}

export type AnalysisListener = (snapshot: AnalysisSnapshot) => void
