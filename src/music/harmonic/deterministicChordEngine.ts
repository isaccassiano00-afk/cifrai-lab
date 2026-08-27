import type { ChordRecognitionEngine, HarmonicAnalysisResult, HarmonicFrame } from '../../types/harmonicAnalysis'
import { estimateBeat } from './beatTracker'
import { ChromaExtractor } from './chromaExtractor'
import { consolidateChordEvents } from './chordEventConsolidator'
import { rankChordCandidates } from './chordVocabulary'
import { detectPolyphonicKey } from './polyphonicKeyDetector'
import { detectHarmonicSections } from './structureDetector'
import { smoothChordFrames } from './temporalSmoothing'

const percentile = (values: number[], value: number) => values.length ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * value))]! : 0

function waveformEnvelope(samples: Float32Array, points = 600): number[] {
  const step = Math.max(1, Math.ceil(samples.length / points))
  const result: number[] = []
  for (let start = 0; start < samples.length; start += step) {
    let peak = 0
    for (let index = start; index < Math.min(samples.length, start + step); index += 1) peak = Math.max(peak, Math.abs(samples[index] ?? 0))
    result.push(peak)
  }
  return result
}

export class DeterministicChordRecognitionEngine implements ChordRecognitionEngine {
  readonly name = 'Cifrai Harmonic DSP v1'
  constructor(readonly frameSize = 4096, readonly hopSize = 2048) {}

  async analyze(samples: Float32Array, sampleRate: number, sourceName = 'Áudio', onUpdate?: Parameters<ChordRecognitionEngine['analyze']>[3]): Promise<HarmonicAnalysisResult> {
    const startedAt = performance.now()
    const extractor = new ChromaExtractor(this.frameSize)
    const frames: HarmonicFrame[] = []
    const frameTimes: number[] = []
    const durationMs = samples.length / sampleRate * 1000
    onUpdate?.({ progress: 0, phase: 'preprocessing', currentChord: null, key: null })
    for (let offset = 0; offset < samples.length; offset += this.hopSize) {
      const tick = performance.now()
      const input = new Float32Array(this.frameSize)
      input.set(samples.subarray(offset, Math.min(samples.length, offset + this.frameSize)))
      const features = extractor.extract(input, sampleRate)
      const candidates = rankChordCandidates(features.chroma, features.bassChroma, null, false, features.rms)
      frames.push({
        timestampMs: offset / sampleRate * 1000,
        durationMs: Math.min(this.hopSize, samples.length - offset) / sampleRate * 1000,
        ...features,
        candidates,
        selectedChord: candidates[0]!.chord,
        confidence: candidates[0]!.confidence,
      })
      frameTimes.push(performance.now() - tick)
      if (frames.length % 24 === 0) {
        onUpdate?.({ progress: Math.min(0.68, offset / Math.max(1, samples.length) * 0.68), phase: 'features', currentChord: candidates[0] ?? null, key: null })
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
      }
    }
    let key = detectPolyphonicKey(frames)
    const keyPitchClass = key.primary?.tonicPitchClass ?? null
    for (const frame of frames) frame.candidates = rankChordCandidates(frame.chroma, frame.bassChroma, keyPitchClass, false, frame.rms)
    onUpdate?.({ progress: 0.76, phase: 'smoothing', currentChord: null, key })
    const smoothed = smoothChordFrames(frames)
    const chordEvents = consolidateChordEvents(smoothed)
    key = detectPolyphonicKey(smoothed)
    const beat = estimateBeat(smoothed, this.hopSize / sampleRate * 1000)
    onUpdate?.({ progress: 0.9, phase: 'structure', currentChord: null, key })
    const sections = detectHarmonicSections(chordEvents)
    const totalProcessingMs = performance.now() - startedAt
    const result: HarmonicAnalysisResult = {
      engine: this.name,
      sourceName,
      sampleRate,
      durationMs,
      key,
      beat,
      frames: smoothed,
      chordEvents,
      sections,
      waveform: waveformEnvelope(samples),
      metrics: {
        durationMs,
        framesProcessed: frames.length,
        frameSize: this.frameSize,
        hopSize: this.hopSize,
        averageFrameProcessingMs: frameTimes.reduce((sum, value) => sum + value, 0) / Math.max(1, frameTimes.length),
        p95FrameProcessingMs: percentile(frameTimes, 0.95),
        totalProcessingMs,
        realTimeFactor: totalProcessingMs / Math.max(1, durationMs),
        estimatedWorkingMemoryBytes: samples.byteLength + frames.length * (12 * 3 * 8 + 720),
      },
      limitations: [
        'Estimativa local baseada em espectro, HPCP/chroma, baixo, contexto tonal e suavização temporal.',
        'Misturas densas, distorção, afinações alternativas e inversões podem reduzir a precisão.',
        'Seções A/B/C indicam repetição harmônica; não afirmam verso ou refrão.',
      ],
    }
    onUpdate?.({ progress: 1, phase: 'complete', currentChord: null, key })
    return result
  }
}
