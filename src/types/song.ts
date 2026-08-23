export type MusicalMode = 'major' | 'minor'
export type SongSource = 'user' | 'public-domain' | 'licensed' | 'test-generated'
export type SectionType = 'intro' | 'verse' | 'pre-chorus' | 'chorus' | 'bridge' | 'outro' | 'other'

export interface TimeSignature {
  beats: number
  beatUnit: number
}

export interface SongMelodyEvent {
  id: string
  startMs: number
  endMs: number
  durationMs: number
  startBeat: number
  durationBeats: number
  midi: number
  pitchClass: number
  noteName: string
  octave: number
  meanFrequency: number
  meanCents: number
  confidence: number
  source: 'manual' | 'microphone' | 'midi' | 'musicxml' | 'synthetic'
}

export interface SongSection {
  id: string
  name: string
  type: SectionType
  startEventIndex: number
  endEventIndex: number
  startBeat: number
  endBeat: number
}

export interface HarmonyEvent {
  id: string
  chord: string
  startBeat: number
  durationBeats: number
  startEventIndex: number
  endEventIndex: number
  function?: string
  sectionId?: string
}

export interface TempoPoint {
  beat: number
  bpm: number
}

export interface SavedReharmonization {
  id: string
  name: string
  level: ReharmonizationLevel
  harmony: HarmonyEvent[]
  createdAt: string
}

export interface SongVersion {
  id: string
  songId: string
  versionName: string
  canonicalKey: string
  mode: MusicalMode
  bpmReference: number
  timeSignature: TimeSignature
  melody: SongMelodyEvent[]
  harmony: HarmonyEvent[]
  sections: SongSection[]
  tempoMap: TempoPoint[]
  validated: boolean
  validationNotes?: string
  createdAt: string
}

export interface Song {
  id: string
  title: string
  artist?: string
  composer?: string
  canonicalKey: string
  mode: MusicalMode
  bpmReference: number
  timeSignature: TimeSignature
  metadata: {
    source: SongSource
    license?: string
    notes?: string
    tags: string[]
  }
  versions: SongVersion[]
  offlineAvailable: boolean
  savedReharmonizations: SavedReharmonization[]
  createdAt: string
  updatedAt: string
}

export type ReharmonizationLevel = 'original' | 'simplify' | 'light' | 'worship' | 'gospel' | 'advanced'
export type MelodyGuardRating = 'SAFE' | 'TENSION' | 'CONFLICT'

export interface SongRecognitionCandidate {
  songId: string
  versionId: string
  title: string
  artist?: string
  matchScore: number
  fingerprintScore: number
  alignmentScore: number
  margin: number
  matchedStartIndex: number
  matchedEndIndex: number
  transposition: number
  transpositionConfidence: number
  performanceKey: string | null
}

export interface RecognitionSnapshot {
  status: 'insufficient' | 'searching' | 'possible' | 'recognized' | 'unknown'
  candidates: SongRecognitionCandidate[]
  locked: SongRecognitionCandidate | null
  queryEventCount: number
  processingTimeMs: number
  candidateChanges: number
}

export interface LivePositionSnapshot {
  status: 'searching' | 'synced' | 'uncertain' | 'lost' | 'paused'
  referenceEventIndex: number | null
  performanceEventIndex: number | null
  tempoFactor: number
  transposition: number
  alignmentCost: number
  confidence: number
  currentSection: SongSection | null
  currentChord: HarmonyEvent | null
  nextChord: HarmonyEvent | null
  progressWithinChord: number
  resyncCount: number
  lastRecovery: string | null
  processingTimeMs: number
}

export interface ExperimentalSessionMetrics {
  id: string
  songId?: string
  versionId?: string
  startedAt: string
  endedAt?: string
  recognitionTimeMs: number | null
  keyDetectionTimeMs: number | null
  songMatchScore: number | null
  transpositionConfidence: number | null
  liveMeanError: number | null
  resyncCount: number
  matcherLatencyMs: number[]
  livePositionLatencyMs: number[]
}
