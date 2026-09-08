import type { ChordRecognitionEngine, HarmonicAnalysisResult, HarmonicFrame } from '../../types/harmonicAnalysis'
import { estimateBeat } from './beatTracker'
import { ChromaExtractor } from './chromaExtractor'
import { consolidateChordEvents } from './chordEventConsolidator'
import { rankChordCandidates } from './chordVocabulary'
import { detectPolyphonicKey } from './polyphonicKeyDetector'
import { detectHarmonicSections } from './structureDetector'
import { smoothChordFrames } from './temporalSmoothing'
import { HARMONIC_RESAMPLER_WORKSPACE_BYTES, HARMONIC_SAMPLE_RATE, normalizeHarmonicPcm } from './harmonicSampleRate'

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

  async analyze(samples: Float32Array, sampleRate: number, sourceName = 'Áudio', onUpdate?: Parameters<ChordRecognitionEngine['analyze']>[3], signal?: AbortSignal): Promise<HarmonicAnalysisResult> {
    signal?.throwIfAborted()
    if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000 || !samples.length) throw new Error('Áudio vazio ou sample rate inválido.')
    if (samples.length / sampleRate > 300) throw new Error('Analise trechos de até 5 minutos para preservar a memória do dispositivo.')
    if (!Number.isInteger(this.frameSize) || !Number.isInteger(this.hopSize) || this.frameSize < 1024 || (this.frameSize & (this.frameSize - 1)) !== 0 || this.hopSize < 1 || this.hopSize > this.frameSize) throw new Error('Configuração de janela harmônica inválida.')
    const startedAt = performance.now()
    const originalPcmBytes = samples.byteLength
    const needsResampling = sampleRate !== HARMONIC_SAMPLE_RATE
    const durationMs = samples.length / sampleRate * 1000
    onUpdate?.({ progress: 0, phase: 'preprocessing', currentChord: null, key: null, elapsedMs: 0, totalMs: durationMs, chordEvents: [] })
    samples = await normalizeHarmonicPcm(samples, sampleRate, signal, (progress) => {
      onUpdate?.({ progress: progress * .08, phase: 'preprocessing', currentChord: null, key: null, elapsedMs: 0, totalMs: durationMs, chordEvents: [] })
    })
    sampleRate = HARMONIC_SAMPLE_RATE
    const extractor = new ChromaExtractor(this.frameSize)
    const frames: HarmonicFrame[] = []
    const frameTimes: number[] = []
    for (let offset = 0; offset < samples.length; offset += this.hopSize) {
      const tick = performance.now()
      const input = new Float32Array(this.frameSize)
      input.set(samples.subarray(offset, Math.min(samples.length, offset + this.frameSize)))
      if (!input.every(Number.isFinite)) throw new Error('O áudio contém amostras inválidas (NaN/Infinity).')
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
        if (onUpdate) {
          const recent = frames.slice(-256)
          const partial = consolidateChordEvents(smoothChordFrames(recent))
          const last = partial.at(-1)
          onUpdate({ progress: (needsResampling ? .08 : 0) + offset / samples.length * (needsResampling ? .6 : .68), phase: 'features',
            currentChord: last ? { ...last, score: last.confidence } : null, key: detectPolyphonicKey(recent),
            chordEvents: partial, elapsedMs: Math.min(durationMs, (offset + this.hopSize) / sampleRate * 1000), totalMs: durationMs })
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        signal?.throwIfAborted()
      }
    }
    let key = detectPolyphonicKey(frames)
    signal?.throwIfAborted()
    const primary = key.status === 'estimated' ? key.primary : null
    for (const frame of frames) frame.candidates = rankChordCandidates(frame.chroma, frame.bassChroma, primary?.tonicPitchClass ?? null, false, frame.rms, primary?.mode)
    onUpdate?.({ progress: 0.76, phase: 'smoothing', currentChord: null, key, elapsedMs: durationMs, totalMs: durationMs })
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    signal?.throwIfAborted()
    const smoothed = smoothChordFrames(frames)
    const chordEvents = consolidateChordEvents(smoothed)
    key = detectPolyphonicKey(smoothed)
    const beat = estimateBeat(smoothed, this.hopSize / sampleRate * 1000)
    onUpdate?.({ progress: 0.9, phase: 'structure', currentChord: null, key, chordEvents, elapsedMs: durationMs, totalMs: durationMs })
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    signal?.throwIfAborted()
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
        // Approximate JS arrays/candidates plus smoothing workspace, not measured heap/RSS.
        estimatedWorkingMemoryBytes: samples.byteLength + frames.length * 4096 + (needsResampling ? originalPcmBytes + HARMONIC_RESAMPLER_WORKSPACE_BYTES : 0),
      },
      limitations: [
        'Estimativa local baseada em espectro, HPCP/chroma, baixo, contexto tonal e suavização temporal.',
        'Misturas densas, distorção, afinações alternativas e inversões podem reduzir a precisão.',
        'Seções A/B/C indicam repetição harmônica; não afirmam verso ou refrão.',
        'Confiança é um escore heurístico, não uma probabilidade calibrada de acerto.',
        'Compasso permanece desconhecido sem evidência métrica; a cifra agrupa eventos, não compassos certificados.',
      ],
    }
    signal?.throwIfAborted()
    onUpdate?.({ progress: 1, phase: 'complete', currentChord: null, key, chordEvents, elapsedMs: durationMs, totalMs: durationMs })
    return result
  }
}
