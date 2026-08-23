import type { MelodyNote } from './music'

export type MelodyContour = 'up' | 'down' | 'same'

export interface MelodyFeatureEvent {
  sourceIndex: number
  midi: number
  pitchClass: number
  interval: number | null
  contour: MelodyContour
  durationMs: number
  relativeDuration: number
  timestamp: number
  confidence: number
  stability: number
}

export interface MelodySequence {
  originalEvents: MelodyNote[]
  normalizedEvents: MelodyNote[]
  events: MelodyFeatureEvent[]
  midi: number[]
  pitchClasses: number[]
  intervals: number[]
  contour: MelodyContour[]
  normalizedDurations: number[]
  normalization: {
    inputEventCount: number
    outputEventCount: number
    removedEventCount: number
    mergedEventCount: number
    medianDurationMs: number
  }
}

export interface MelodyReference {
  id: string
  name: string
  artist?: string
  referenceKey?: string
  originalEvents: MelodyNote[]
  sequence: MelodySequence
  createdAt: string
}

export type MelodyMatchConfidence = 'insufficient' | 'no-match' | 'ambiguous' | 'medium' | 'high'

export interface MelodyMatchResult {
  referenceId: string
  referenceName: string
  artist?: string
  similarity: number
  matchedStartIndex: number
  matchedEndIndex: number
  estimatedTransposition: number
  transpositionConfidence: number
  normalizedCost: number
  alignmentPairs: Array<{ queryIndex: number; referenceIndex: number; cost: number }>
  alignedEventCount: number
  queryEventCount: number
  referenceEventCount: number
}

export interface MelodyMatchEvaluation {
  status: MelodyMatchConfidence
  results: MelodyMatchResult[]
  best: MelodyMatchResult | null
  second: MelodyMatchResult | null
  margin: number
  minimumEvents: number
  processingTimeMs: number
}

export interface MelodyMatcher {
  match(query: MelodySequence, candidates: MelodyReference[]): MelodyMatchResult[]
}
