export type ChordQuality = 'major' | 'minor' | 'diminished' | 'augmented' | 'sus2' | 'sus4' | '7' | 'maj7' | 'm7' | 'none'

export interface ChordCandidate {
  chord: string
  root: string | null
  rootPitchClass: number | null
  bass: string | null
  bassPitchClass: number | null
  quality: ChordQuality
  score: number
  confidence: number
}

export interface HarmonicFrame {
  timestampMs: number
  durationMs: number
  chroma: number[]
  hpcp: number[]
  bassChroma: number[]
  spectrum: number[]
  rms: number
  spectralFlux: number
  candidates: ChordCandidate[]
  selectedChord: string
  confidence: number
}

export interface ChordEvent {
  id: string
  startMs: number
  endMs: number
  durationMs: number
  chord: string
  root: string | null
  rootPitchClass: number | null
  bass: string | null
  bassPitchClass: number | null
  quality: ChordQuality
  confidence: number
  frameCount: number
  needsReview: boolean
}

export interface PolyphonicKeyCandidate {
  tonic: string
  tonicPitchClass: number
  mode: 'major' | 'minor'
  label: string
  score: number
  confidence: number
}

export interface PolyphonicKeyEstimate {
  status: 'insufficient' | 'ambiguous' | 'estimated'
  primary: PolyphonicKeyCandidate | null
  alternatives: PolyphonicKeyCandidate[]
  ambiguityLabel: string | null
}

export interface BeatEstimate {
  bpm: number | null
  confidence: number
  timeSignature: '4/4' | '3/4' | 'unknown'
  beatTimesMs: number[]
}

export interface HarmonicSection {
  id: string
  name: string
  startMs: number
  endMs: number
  startEventIndex: number
  endEventIndex: number
  signature: string[]
  confidence: number
}

export interface HarmonicAnalysisMetrics {
  durationMs: number
  framesProcessed: number
  frameSize: number
  hopSize: number
  averageFrameProcessingMs: number
  p95FrameProcessingMs: number
  totalProcessingMs: number
  realTimeFactor: number
  estimatedWorkingMemoryBytes: number
}

export interface HarmonicAnalysisResult {
  engine: string
  sourceName: string
  sampleRate: number
  durationMs: number
  key: PolyphonicKeyEstimate
  beat: BeatEstimate
  frames: HarmonicFrame[]
  chordEvents: ChordEvent[]
  sections: HarmonicSection[]
  waveform: number[]
  metrics: HarmonicAnalysisMetrics
  limitations: string[]
}

export interface HarmonicAnalysisUpdate {
  progress: number
  phase: 'preprocessing' | 'features' | 'smoothing' | 'structure' | 'complete'
  currentChord: ChordCandidate | null
  key: PolyphonicKeyEstimate | null
  chordEvents?: ChordEvent[]
  elapsedMs?: number
  totalMs?: number
}

export interface ChordRecognitionEngine {
  readonly name: string
  analyze(
    samples: Float32Array,
    sampleRate: number,
    sourceName?: string,
    onUpdate?: (update: HarmonicAnalysisUpdate) => void,
    signal?: AbortSignal,
  ): Promise<HarmonicAnalysisResult>
}

export interface HarmonicGroundTruth {
  /** Legacy references without a unit use milliseconds. New references should be explicit. */
  timeUnit?: 'seconds' | 'milliseconds'
  key: string
  mode?: 'major' | 'minor'
  chords: Array<{ start: number; end: number; chord: string }>
}

export interface HarmonicGoldenMetrics {
  keyAccuracy: number
  chordAccuracy: number
  rootAccuracy: number | null
  qualityAccuracy: number | null
  weightedChordSymbolRecall: number
  meanBoundaryErrorMs: number | null
  falseChangesPerMinute: number
  referenceDurationMs: number
  annotatedDurationMs: number
  evaluatedHarmonicDurationMs: number
  matchedBoundaryCount: number
  missedBoundaryCount: number
  extraBoundaryCount: number
}
