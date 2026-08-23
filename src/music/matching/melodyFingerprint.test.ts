import { describe, expect, it } from 'vitest'
import { melodyNotesFromMidi, normalizeMelodyEvents } from '../../melody/melodyRepresentation'
import { createMelodyFingerprint, fingerprintSimilarity } from './melodyFingerprint'

describe('MelodyFingerprint', () => {
  it('é invariável à transposição e ao andamento global', () => {
    const reference = normalizeMelodyEvents(melodyNotesFromMidi([60, 62, 64, 67, 64], [400, 500, 600, 400, 800]))
    const performed = normalizeMelodyEvents(melodyNotesFromMidi([67, 69, 71, 74, 71], [800, 1000, 1200, 800, 1600]))
    expect(createMelodyFingerprint(performed).intervals).toEqual(createMelodyFingerprint(reference).intervals)
    expect(fingerprintSimilarity(createMelodyFingerprint(reference), createMelodyFingerprint(performed))).toBe(1)
  })

  it('separa contornos diferentes', () => {
    const ascending = normalizeMelodyEvents(melodyNotesFromMidi([60, 62, 64, 67, 69]))
    const mixed = normalizeMelodyEvents(melodyNotesFromMidi([60, 59, 64, 58, 67]))
    expect(fingerprintSimilarity(createMelodyFingerprint(ascending), createMelodyFingerprint(mixed))).toBeLessThan(0.5)
  })
})
