import type { BeatEstimate, ChordCandidate, ChordEvent, HarmonicFrame, PolyphonicKeyEstimate } from '../../types/harmonicAnalysis'
import { ChromaExtractor } from './chromaExtractor'
import { rankChordCandidates } from './chordVocabulary'
import { detectPolyphonicKey } from './polyphonicKeyDetector'
import { estimateBeat } from './beatTracker'

/** Bounded feature history; live decisions require sustained evidence, not a frame label. */
export class ProgressiveHarmonicAnalyzer {
  private readonly extractor: ChromaExtractor
  private frames: HarmonicFrame[] = []
  private events: ChordEvent[] = []
  private pending: { candidate: ChordCandidate; sinceMs: number; sum: number; frames: number; priorSum: number } | null = null
  private current: ChordCandidate | null = null
  private confidenceSum = 0
  private confidenceFrames = 0
  private lastContextMs = -Infinity
  private frameCount = 0
  private key: PolyphonicKeyEstimate = { status: 'insufficient', primary: null, alternatives: [], ambiguityLabel: null }
  private beat: BeatEstimate = { bpm: null, confidence: 0, timeSignature: 'unknown', beatTimesMs: [] }

  constructor(private readonly sampleRate: number, private readonly frameSize = 4096, private readonly hopSize = 2048) {
    this.extractor = new ChromaExtractor(frameSize)
  }

  push(input: Float32Array) {
    const started = performance.now()
    const timestampMs = this.frameCount++ * this.hopSize / this.sampleRate * 1000
    const durationMs = this.hopSize / this.sampleRate * 1000
    const features = this.extractor.extract(input, this.sampleRate)
    const primary = this.key.status === 'estimated' ? this.key.primary : null
    const candidates = rankChordCandidates(features.chroma, features.bassChroma, primary?.tonicPitchClass ?? null, false, features.rms, primary?.mode)
    const best = candidates[0]!
    const currentEvidence = candidates.find((candidate) => candidate.chord === this.current?.chord)?.confidence ?? 0
    if (this.current) { this.confidenceSum += currentEvidence; this.confidenceFrames += 1 }
    this.frames.push({ timestampMs, durationMs, ...features, candidates, selectedChord: best.chord, confidence: best.confidence })
    if (timestampMs - this.frames[0]!.timestampMs > 30_000) this.frames.shift()
    if (timestampMs - this.lastContextMs >= 1_000) {
      this.key = detectPolyphonicKey(this.frames)
      this.beat = estimateBeat(this.frames, durationMs)
      this.lastContextMs = timestampMs
    }
    if (best.chord === this.current?.chord) {
      this.pending = null
    } else {
      if (this.pending?.candidate.chord !== best.chord) this.pending = { candidate: best, sinceMs: timestampMs, sum: 0, frames: 0, priorSum: 0 }
      this.pending.sum += best.confidence; this.pending.frames += 1; this.pending.priorSum += currentEvidence
      const minimumMs = best.quality === 'none' ? 750 : 420
      if (timestampMs + durationMs - this.pending.sinceMs >= minimumMs) {
        const startMs = this.events.length ? this.pending.sinceMs : 0
        const previous = this.events.at(-1)
        if (previous) {
          previous.endMs = startMs; previous.durationMs = startMs - previous.startMs
          previous.frameCount = Math.round(previous.durationMs / durationMs)
          previous.confidence = (this.confidenceSum - this.pending.priorSum) / Math.max(1, this.confidenceFrames - this.pending.frames)
          previous.needsReview = previous.confidence < 0.65
        }
        this.confidenceSum = this.pending.sum; this.confidenceFrames = this.pending.frames
        this.current = { ...this.pending.candidate, confidence: this.confidenceSum / this.confidenceFrames }
        this.events.push({ ...this.current, id: `live-${this.events.length}`, startMs, endMs: timestampMs + durationMs,
          durationMs: timestampMs + durationMs - startMs, frameCount: 1, needsReview: this.current.confidence < 0.65 })
        this.pending = null
      }
    }
    const event = this.events.at(-1)
    if (event && this.current) {
      event.endMs = timestampMs + durationMs; event.durationMs = event.endMs - event.startMs
      event.frameCount = Math.round(event.durationMs / durationMs)
      event.confidence = this.confidenceSum / Math.max(1, this.confidenceFrames)
      event.needsReview = event.confidence < 0.65
      this.current = { ...this.current, confidence: event.confidence }
    }
    return { currentChord: this.current, key: this.key, beat: this.beat, rms: features.rms,
      elapsedMs: (this.frameSize + (this.frameCount - 1) * this.hopSize) / this.sampleRate * 1000,
      processingMs: performance.now() - started, estimatedMemoryBytes: this.frames.length * 4096 + this.events.length * 512 }
  }

  snapshotEvents(): ChordEvent[] { return this.events.map((event) => ({ ...event })) }
}
