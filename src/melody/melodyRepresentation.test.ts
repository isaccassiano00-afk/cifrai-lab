import { describe, expect, it } from 'vitest'
import { midiToFrequency, midiToNoteParts } from '../music/noteUtils'
import type { MelodyNote } from '../types/music'
import { createMelodyReference, normalizeMelodyEvents, restoreMelodyReference } from './melodyRepresentation'

function notes(midis: number[], durations = midis.map(() => 500), confidence = 0.94): MelodyNote[] {
  let timestamp = 0
  return midis.map((midi, index) => {
    const durationMs = durations[index] ?? 500
    const parts = midiToNoteParts(midi)
    const note: MelodyNote = {
      timestamp,
      midi,
      note: parts.note,
      noteName: parts.noteName,
      octave: parts.octave,
      averageFrequency: midiToFrequency(midi),
      averageCents: 0,
      durationMs,
      confidence,
    }
    timestamp += durationMs
    return note
  })
}

describe('representação melódica derivada', () => {
  it('preserva os eventos originais e produz intervalos, contorno e duração relativa', () => {
    const source = notes([60, 62, 64, 67, 64, 62], [500, 500, 1000, 500, 500, 500])
    const sequence = normalizeMelodyEvents(source)
    expect(sequence.originalEvents).toEqual(source)
    expect(sequence.originalEvents).not.toBe(source)
    expect(sequence.midi).toEqual([60, 62, 64, 67, 64, 62])
    expect(sequence.pitchClasses).toEqual([0, 2, 4, 7, 4, 2])
    expect(sequence.intervals).toEqual([2, 2, 3, -3, -2])
    expect(sequence.contour).toEqual(['up', 'up', 'up', 'down', 'down'])
    expect(sequence.normalizedDurations[2]).toBe(2)
    expect(sequence.events.every((event) => event.stability > 0.9)).toBe(true)
  })

  it('remove falsos eventos e reduz repetição e ornamentação curta de forma conservadora', () => {
    const source = notes([60, 60, 61, 60, 62, 64], [300, 250, 70, 500, 40, 500])
    source[4]!.confidence = 0.3
    const sequence = normalizeMelodyEvents(source, { minimumDurationMs: 60 })
    expect(sequence.midi).toEqual([60, 64])
    expect(sequence.normalization.removedEventCount).toBe(1)
    expect(sequence.normalization.mergedEventCount).toBeGreaterThanOrEqual(3)
  })

  it('reconstrói dados importados sem confiar em campos derivados do JSON', () => {
    const reference = createMelodyReference('Teste 01', notes([60, 62, 64, 67]), { artist: 'Laboratório' })
    const imported = restoreMelodyReference({ ...reference, sequence: { midi: [99] } })
    expect(imported.name).toBe('Teste 01')
    expect(imported.artist).toBe('Laboratório')
    expect(imported.sequence.midi).toEqual([60, 62, 64, 67])
  })
})

