import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProgressiveHarmonicAnalyzer } from './progressiveAnalyzer'
import { createSyntheticChordProgression } from './testSignal'
import * as chordVocabulary from './chordVocabulary'

const sampleRate = 22_050
const frameSize = 4096
const hopSize = 2048
afterEach(() => vi.restoreAllMocks())

function stream(samples: Float32Array, analyzer = new ProgressiveHarmonicAnalyzer(sampleRate)) {
  const updates: ReturnType<ProgressiveHarmonicAnalyzer['push']>[] = []
  for (let offset = 0; offset < samples.length; offset += hopSize) {
    const frame = new Float32Array(frameSize)
    frame.set(samples.subarray(offset, offset + frameSize))
    updates.push(analyzer.push(frame))
  }
  return { analyzer, updates }
}

describe('análise harmônica progressiva', () => {
  it('forma histórico e contexto tonal ao receber frames sobrepostos do fluxo', () => {
    const samples = createSyntheticChordProgression([
      { chord: 'C', durationSeconds: 2 }, { chord: 'F', durationSeconds: 2 },
      { chord: 'G', durationSeconds: 2 }, { chord: 'C', durationSeconds: 2 },
    ], sampleRate)
    const { analyzer, updates } = stream(samples)
    const events = analyzer.snapshotEvents()
    expect(updates[0]?.currentChord).toBeNull()
    expect(updates[0]?.key.status).toBe('insufficient')
    expect(updates.at(-1)?.key.primary).not.toBeNull()
    expect(updates.at(-1)?.key.status).not.toBe('insufficient')
    expect(events.length).toBeGreaterThanOrEqual(3)
    expect(events.length).toBeLessThanOrEqual(6)
    expect(events.slice(0, -1).every((event) => event.durationMs >= 420)).toBe(true)
    expect(events.every((event, index) => !index || event.startMs === events[index - 1]!.endMs)).toBe(true)
    expect(updates.at(-1)!.elapsedMs).toBeGreaterThanOrEqual(8000)
  })

  it('não aceita uma troca que dura menos que a evidência mínima', () => {
    const samples = createSyntheticChordProgression([
      { chord: 'C', durationSeconds: 2 }, { chord: 'F', durationSeconds: .15 }, { chord: 'C', durationSeconds: 2 },
    ], sampleRate)
    const { analyzer } = stream(samples)
    expect(analyzer.snapshotEvents().map((event) => event.chord)).toEqual(['C'])
  })

  it('entrega cópias dos eventos para edição sem alterar o estado de captura', () => {
    const samples = createSyntheticChordProgression([{ chord: 'C', durationSeconds: 2 }], sampleRate)
    const { analyzer } = stream(samples)
    const first = analyzer.snapshotEvents()
    const original = first[0]!.chord
    first[0]!.chord = 'Bdim'
    first.pop()
    expect(analyzer.snapshotEvents()[0]?.chord).toBe(original)
  })

  it('limita o histórico de features após 30s e mantém silêncio como N', () => {
    const analyzer = new ProgressiveHarmonicAnalyzer(8000)
    const silent = new Float32Array(frameSize)
    let memoryAtHalf = 0
    let last: ReturnType<ProgressiveHarmonicAnalyzer['push']> | undefined
    for (let index = 0; index < 260; index += 1) {
      last = analyzer.push(silent)
      if (index === 130) memoryAtHalf = last.estimatedMemoryBytes
    }
    expect(last!.elapsedMs).toBeGreaterThan(60_000)
    expect(last!.estimatedMemoryBytes).toBeLessThanOrEqual(memoryAtHalf + 4096)
    expect(last!.key.status).toBe('insufficient')
    expect(last!.beat.bpm).toBeNull()
    expect(analyzer.snapshotEvents().map((event) => event.chord)).toEqual(['N'])
  })

  it('conserva todos os frames nos eventos após confirmar trocas retroativas', () => {
    const samples = createSyntheticChordProgression([
      { chord: 'C', durationSeconds: 2 }, { chord: 'F', durationSeconds: 2 }, { chord: 'G', durationSeconds: 2 },
    ], sampleRate)
    const { analyzer, updates } = stream(samples)
    const events = analyzer.snapshotEvents()
    const hopMs = hopSize / sampleRate * 1000
    expect(events.length).toBeGreaterThanOrEqual(3)
    expect(events.reduce((sum, event) => sum + event.frameCount, 0)).toBe(updates.length)
    for (const event of events) {
      expect(event.frameCount * hopMs).toBeCloseTo(event.durationMs, 7)
    }
    expect(events.at(-1)!.endMs).toBeCloseTo(updates.length * hopMs, 7)
  })

  it('agrega confiança sustentada e transfere evidência pendente ao novo acorde', () => {
    // Control the recognizer evidence to test temporal aggregation separately
    // from FFT/recognition accuracy. Every update is a real analyzer push.
    const rank = vi.spyOn(chordVocabulary, 'rankChordCandidates')
    const candidate = (chord: string, confidence: number) => ({ chord, ...chordVocabulary.parseDetectedChord(chord), confidence, score: confidence })
    const analyzer = new ProgressiveHarmonicAnalyzer(8000)
    const frame = new Float32Array(frameSize)
    const push = (chord: string, confidence: number, previousConfidence = 0) => {
      rank.mockReturnValue([candidate(chord, confidence), ...(chord === 'C' ? [] : [candidate('C', previousConfidence)])])
      return analyzer.push(frame)
    }
    push('C', .2)
    const firstConfirmed = push('C', .4)
    expect(firstConfirmed.currentChord?.confidence).toBeCloseTo(.3, 8)
    expect(analyzer.snapshotEvents()[0]?.needsReview).toBe(true)
    push('C', .8); push('C', 1)
    const sustained = push('C', .9)
    expect(sustained.currentChord?.confidence).toBeCloseTo(.66, 8)
    expect(analyzer.snapshotEvents()[0]?.needsReview).toBe(false)
    expect(firstConfirmed.currentChord?.confidence).toBeCloseTo(.3, 8)

    push('F', .4, .1)
    const transition = push('F', .8, .2)
    expect(transition.currentChord?.chord).toBe('F')
    expect(transition.currentChord?.confidence).toBeCloseTo(.6, 8)
    push('F', 1)
    const events = analyzer.snapshotEvents()
    expect(events.map((event) => event.chord)).toEqual(['C', 'F'])
    expect(events[0]?.confidence).toBeCloseTo(.66, 8)
    expect(events[1]?.confidence).toBeCloseTo((.4 + .8 + 1) / 3, 8)
    expect(events.map((event) => event.frameCount)).toEqual([5, 3])
    expect(events[0]?.endMs).toBe(events[1]?.startMs)
  })
})
