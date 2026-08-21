import { describe, expect, it } from 'vitest'
import {
  centsFromFrequency,
  frequencyToMidi,
  frequencyToMusicalPitch,
  midiToFrequency,
  midiToNoteParts,
  transposeMidi,
  transposeNote,
} from './noteUtils'

describe('conversões de afinação', () => {
  it.each([
    [440, 69, 'A4'],
    [261.63, 60, 'C4'],
    [329.63, 64, 'E4'],
  ])('converte %f Hz para MIDI e nome', (frequency, expectedMidi, expectedNote) => {
    expect(frequencyToMidi(frequency)).toBeCloseTo(expectedMidi, 2)
    expect(frequencyToMusicalPitch(frequency).note).toBe(expectedNote)
  })

  it('converte MIDI de volta para frequência e nota', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 8)
    expect(midiToNoteParts(60)).toEqual({ noteName: 'C', octave: 4, note: 'C4' })
  })

  it('calcula cents com relação logarítmica', () => {
    expect(centsFromFrequency(440, 440)).toBeCloseTo(0, 8)
    expect(centsFromFrequency(445, 440)).toBeCloseTo(19.56, 1)
    expect(frequencyToMusicalPitch(439.2).cents).toBeCloseTo(-3.15, 1)
  })

  it('aceita uma referência de afinação diferente', () => {
    expect(frequencyToMidi(442, 442)).toBeCloseTo(69, 8)
    expect(midiToFrequency(69, 442)).toBe(442)
  })
})

describe('transposição', () => {
  it('transpõe MIDI e notas preservando oitava', () => {
    expect(transposeMidi(60, 7)).toBe(67)
    expect(transposeNote('C4', 7)).toBe('G4')
    expect(transposeNote('B4', 1)).toBe('C5')
    expect(transposeNote('Bb3', 2)).toBe('C4')
  })
})
