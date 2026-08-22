import { describe, expect, it } from 'vitest'
import { midiToFrequency, midiToNoteParts } from '../music/noteUtils'
import type { MelodyReference } from '../types/melodyMatching'
import type { MelodyNote } from '../types/music'
import { createMelodyReference, normalizeMelodyEvents } from './melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from './subsequenceDtwMatcher'

function notes(midis: number[], durationScale = 1): MelodyNote[] {
  let timestamp = 0
  return midis.map((midi, index) => {
    const durationMs = (index === 2 ? 800 : 400) * durationScale
    const parts = midiToNoteParts(midi)
    const note: MelodyNote = {
      timestamp,
      midi,
      note: parts.note,
      noteName: parts.noteName,
      octave: parts.octave,
      averageFrequency: midiToFrequency(midi),
      averageCents: index % 2 ? 7 : -4,
      durationMs,
      confidence: 0.92,
    }
    timestamp += durationMs
    return note
  })
}

function reference(id: string, midis: number[]): MelodyReference {
  return createMelodyReference(id, notes(midis), { id })
}

const melody = [60, 62, 64, 67, 64, 62]
const matcher = new SubsequenceDtwMelodyMatcher()

describe('subsequence DTW melódico', () => {
  it('dá alta similaridade para a mesma melodia', () => {
    const result = matcher.match(normalizeMelodyEvents(notes(melody)), [reference('same', melody)])[0]
    expect(result?.similarity).toBeGreaterThan(0.95)
    expect(result?.estimatedTransposition).toBe(0)
  })

  it('ignora transposição absoluta e estima o deslocamento em semitons', () => {
    const transposed = melody.map((midi) => midi + 7)
    const result = matcher.match(normalizeMelodyEvents(notes(transposed)), [reference('original', melody)])[0]
    expect(result?.similarity).toBeGreaterThan(0.95)
    expect(result?.estimatedTransposition).toBe(7)
  })

  it('normaliza andamento global', () => {
    const result = matcher.match(normalizeMelodyEvents(notes(melody, 2)), [reference('normal-tempo', melody)])[0]
    expect(result?.similarity).toBeGreaterThan(0.95)
  })

  it('tolera uma nota substituída', () => {
    const withWrongNote = [60, 62, 65, 67, 64, 62]
    const result = matcher.match(normalizeMelodyEvents(notes(withWrongNote)), [reference('target', melody)])[0]
    expect(result?.similarity).toBeGreaterThan(0.78)
  })

  it('tolera uma repetição adicional', () => {
    const withRepeat = [60, 62, 64, 64, 67, 64, 62]
    const result = matcher.match(normalizeMelodyEvents(notes(withRepeat)), [reference('target', melody)])[0]
    expect(result?.similarity).toBeGreaterThan(0.9)
  })

  it('localiza uma query que começa no meio da referência', () => {
    const full = [55, 57, 59, 60, 62, 64, 67, 64, 62, 60]
    const middle = [60, 62, 64, 67, 64]
    const result = matcher.match(normalizeMelodyEvents(notes(middle)), [reference('full', full)])[0]
    expect(result?.similarity).toBeGreaterThan(0.9)
    expect(result?.matchedStartIndex).toBe(3)
    expect(result?.matchedEndIndex).toBe(7)
  })

  it('separa uma melodia diferente', () => {
    const different = [60, 61, 66, 63, 70, 58]
    const result = matcher.match(normalizeMelodyEvents(notes(different)), [reference('target', melody)])[0]
    expect(result?.similarity).toBeLessThan(0.55)
  })

  it('não tenta identificar com duas ou três notas', () => {
    const query = normalizeMelodyEvents(notes([60, 62, 64]))
    const evaluation = matcher.evaluate(query, [reference('target', melody)])
    expect(evaluation.status).toBe('insufficient')
    expect(evaluation.results).toEqual([])
  })

  it('ordena o candidato correto e usa a margem para qualificar confiança', () => {
    const references = [
      reference('wrong-a', [60, 61, 63, 66, 70, 69]),
      reference('target', melody),
      reference('wrong-b', [60, 65, 64, 59, 62, 67]),
    ]
    const evaluation = matcher.evaluate(normalizeMelodyEvents(notes(melody.map((midi) => midi + 2))), references)
    expect(evaluation.best?.referenceId).toBe('target')
    expect(evaluation.status).toBe('high')
    expect(evaluation.margin).toBeGreaterThan(0.12)
  })
})

