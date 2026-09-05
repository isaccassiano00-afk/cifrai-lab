import { describe, expect, it } from 'vitest'
import type { HarmonicAnalysisResult, HarmonicGroundTruth } from '../../types/harmonicAnalysis'
import { parseDetectedChord } from './chordVocabulary'
import { evaluateHarmonicGolden, normalizeGroundTruth, type TimedChord } from './goldenMetrics'

function result(chords: TimedChord[], durationMs = 10_000): HarmonicAnalysisResult {
  return {
    engine: 'golden-metric-unit-test', sourceName: 'intervals', sampleRate: 44100,
    durationMs,
    chordEvents: chords.map((event, index) => ({ id: String(index), ...parseDetectedChord(event.chord), chord: event.chord, startMs: event.start, endMs: event.end, durationMs: event.end - event.start, confidence: 1, frameCount: 1, needsReview: false })),
    key: { status: 'estimated', primary: { tonic: 'F#', tonicPitchClass: 6, mode: 'major', label: 'F# maior', score: 1, confidence: 1 }, alternatives: [], ambiguityLabel: null },
    beat: { bpm: null, confidence: 0, timeSignature: 'unknown', beatTimesMs: [] }, frames: [], sections: [], waveform: [], limitations: [],
    metrics: { durationMs, framesProcessed: 0, frameSize: 4096, hopSize: 2048, averageFrameProcessingMs: 0, p95FrameProcessingMs: 0, totalProcessingMs: 0, realTimeFactor: 0, estimatedWorkingMemoryBytes: 0 },
  }
}

const truth = (chords: TimedChord[]): HarmonicGroundTruth => ({ key: 'Gb', timeUnit: 'milliseconds', chords })

describe('métricas harmônicas de duração exata', () => {
  it('normaliza segundos explícitos e preserva fixtures legados em milissegundos', () => {
    expect(normalizeGroundTruth({ key: 'C', timeUnit: 'seconds', chords: [{ start: .25, end: 4, chord: 'C' }] })).toEqual([{ start: 250, end: 4000, chord: 'C' }])
    expect(normalizeGroundTruth({ key: 'C', chords: [{ start: 250, end: 4000, chord: 'C' }] })).toEqual([{ start: 250, end: 4000, chord: 'C' }])
  })

  it('pondera milissegundos exatos, sem arredondar eventos menores que o antigo passo de20ms', () => {
    const metrics = evaluateHarmonicGolden(result([{ start: 0, end: 7, chord: 'C' }, { start: 7, end: 100, chord: 'D' }]), truth([{ start: 0, end: 100, chord: 'C' }]))
    expect(metrics.weightedChordSymbolRecall).toBeCloseTo(.07, 12)
    expect(metrics.referenceDurationMs).toBe(100)
    expect(metrics.annotatedDurationMs).toBe(100)
  })

  it('exclui gaps e silêncio não anotado, inclusive cauda extra do áudio', () => {
    const metrics = evaluateHarmonicGolden(result([], 120_000), truth([{ start: 1000, end: 2000, chord: 'C' }, { start: 5000, end: 6000, chord: 'Dm' }]))
    expect(metrics.chordAccuracy).toBe(0)
    expect(metrics.rootAccuracy).toBe(0)
    expect(metrics.annotatedDurationMs).toBe(2000)
    expect(metrics.referenceDurationMs).toBe(6000)
    expect(metrics.missedBoundaryCount).toBe(0)
  })

  it('não permite que silêncio explícito infle raiz ou qualidade', () => {
    const metrics = evaluateHarmonicGolden(result([]), truth([{ start: 0, end: 9000, chord: 'N' }, { start: 9000, end: 10000, chord: 'C' }]))
    expect(metrics.chordAccuracy).toBe(.9)
    expect(metrics.rootAccuracy).toBe(0)
    expect(metrics.qualityAccuracy).toBe(0)
    expect(metrics.evaluatedHarmonicDurationMs).toBe(1000)
    const silence = evaluateHarmonicGolden(result([]), truth([{ start: 0, end: 9000, chord: 'N' }]))
    expect(silence.rootAccuracy).toBeNull()
    expect(silence.qualityAccuracy).toBeNull()
  })

  it('compara enarmonia de raiz, baixo e tônica; preserva diferenças de inversão e qualidade', () => {
    const metrics = evaluateHarmonicGolden(result([{ start: 0, end: 1000, chord: 'F#/A#' }]), truth([{ start: 0, end: 1000, chord: 'Gb/Bb' }]))
    expect(metrics.chordAccuracy).toBe(1)
    expect(metrics.keyAccuracy).toBe(1)
    const inverted = evaluateHarmonicGolden(result([{ start: 0, end: 1000, chord: 'F#' }]), truth([{ start: 0, end: 1000, chord: 'Gb/Bb' }]))
    expect(inverted.chordAccuracy).toBe(0)
    expect(inverted.rootAccuracy).toBe(1)
    expect(inverted.qualityAccuracy).toBe(1)
  })

  it('não reutiliza uma fronteira detectada para acertar duas referências próximas', () => {
    const metrics = evaluateHarmonicGolden(result([{ start: 0, end: 1050, chord: 'C' }, { start: 1050, end: 3000, chord: 'F' }]), truth([{ start: 0, end: 1000, chord: 'C' }, { start: 1000, end: 1100, chord: 'D' }, { start: 1100, end: 3000, chord: 'F' }]))
    expect(metrics.matchedBoundaryCount).toBe(1)
    expect(metrics.missedBoundaryCount).toBe(1)
    expect(metrics.meanBoundaryErrorMs).toBe(50)
  })

  it('conta uma troca falsa por detecção extra, mesmo próxima à fronteira correta', () => {
    const metrics = evaluateHarmonicGolden(result([{ start: 0, end: 990, chord: 'C' }, { start: 990, end: 1010, chord: 'D' }, { start: 1010, end: 2000, chord: 'F' }]), truth([{ start: 0, end: 1000, chord: 'C' }, { start: 1000, end: 2000, chord: 'F' }]))
    expect(metrics.matchedBoundaryCount).toBe(1)
    expect(metrics.extraBoundaryCount).toBe(1)
    expect(metrics.falseChangesPerMinute).toBe(30)
  })

  it('não informa erro perfeito de fronteira quando nenhuma foi encontrada', () => {
    const metrics = evaluateHarmonicGolden(result([]), truth([{ start: 0, end: 1000, chord: 'C' }, { start: 1000, end: 2000, chord: 'F' }]))
    expect(metrics.meanBoundaryErrorMs).toBeNull()
    expect(metrics.missedBoundaryCount).toBe(1)
  })

  it('avalia referências Harte sem transformar extensões não suportadas em tríades corretas', () => {
    const reference = truth([{ start: 0, end: 1000, chord: 'D:maj/5' }, { start: 1000, end: 2000, chord: 'B:7(11)/4' }])
    const metrics = evaluateHarmonicGolden(result([{ start: 0, end: 1000, chord: 'D/A' }, { start: 1000, end: 2000, chord: 'B7/E' }]), reference)
    expect(metrics.rootAccuracy).toBe(1)
    expect(metrics.qualityAccuracy).toBe(.5)
    expect(metrics.chordAccuracy).toBe(.5)
  })

  it('rejeita referências ambíguas, sobrepostas ou acordes inválidos', () => {
    expect(() => normalizeGroundTruth(truth([{ start: 0, end: 1000, chord: 'C' }, { start: 900, end: 2000, chord: 'F' }]))).toThrow('sobrepostos')
    expect(() => normalizeGroundTruth(truth([{ start: 0, end: Number.NaN, chord: 'C' }]))).toThrow('inválido')
    expect(() => normalizeGroundTruth(truth([{ start: 0, end: 1000, chord: 'not-a-chord' }]))).toThrow('inválido')
  })
})
