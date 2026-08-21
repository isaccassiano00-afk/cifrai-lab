import { describe, expect, it } from 'vitest'
import type { MelodyNote } from '../types/music'
import { buildPitchClassHistogram, intervalSequence, pitchContour } from './pitchClass'

const note = (midi: number, durationMs = 500): MelodyNote => ({
  timestamp: midi * 10,
  midi,
  note: `${midi}`,
  noteName: 'X',
  octave: 4,
  averageFrequency: 440,
  averageCents: 0,
  durationMs,
  confidence: 1,
})

describe('representação melódica', () => {
  it('agrega oitavas na mesma pitch class e pondera duração', () => {
    const histogram = buildPitchClassHistogram([note(60, 500), note(72, 500), note(67, 1_000)])
    expect(histogram[0]).toBeCloseTo(0.5)
    expect(histogram[7]).toBeCloseTo(0.5)
    expect(histogram.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1)
  })

  it('preserva intervalos e contorno para comparação futura', () => {
    const melody = [note(67), note(69), note(71), note(74), note(71)]
    expect(intervalSequence(melody)).toEqual([2, 2, 3, -3])
    expect(pitchContour(melody)).toEqual([1, 1, 1, -1])
  })
})
