import { describe, expect, it } from 'vitest'
import { melodyNotesFromMidi, normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from '../melody/subsequenceDtwMatcher'
import type { MelodyReference } from '../types/melodyMatching'
import { detectAlignedTransposition } from './transpositionDetector'

describe('detectAlignedTransposition', () => {
  it('usa alinhamento e rejeita outlier de nota errada', () => {
    const referenceSequence = normalizeMelodyEvents(melodyNotesFromMidi([60, 62, 64, 65, 67, 69, 71]))
    const query = normalizeMelodyEvents(melodyNotesFromMidi([62, 64, 66, 68, 69, 71, 73]))
    const reference: MelodyReference = { id: 'ref', name: 'Ref', originalEvents: referenceSequence.originalEvents, sequence: referenceSequence, createdAt: '2026-01-01' }
    const match = new SubsequenceDtwMelodyMatcher().match(query, [reference])[0]!
    const estimate = detectAlignedTransposition(query, referenceSequence, match)
    expect(estimate.semitones).toBe(2)
    expect(estimate.confidence).toBeGreaterThan(0.6)
  })
})
