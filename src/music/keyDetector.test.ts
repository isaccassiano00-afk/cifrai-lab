import { describe, expect, it } from 'vitest'
import type { MelodyNote } from '../types/music'
import { detectKey } from './keyDetector'
import { midiToNoteParts } from './noteUtils'

function notesFromMidi(values: Array<[number, number]>): MelodyNote[] {
  let timestamp = 0
  return values.map(([midi, durationMs]) => {
    const parts = midiToNoteParts(midi)
    const note: MelodyNote = {
      timestamp,
      midi,
      ...parts,
      averageFrequency: 440,
      averageCents: 0,
      durationMs,
      confidence: 0.94,
    }
    timestamp += durationMs
    return note
  })
}

describe('detecção de tonalidade', () => {
  it('não decide com uma única nota', () => {
    const estimate = detectKey(notesFromMidi([[60, 2_000]]))
    expect(estimate.status).toBe('insufficient')
    expect(estimate.primary).toBeNull()
  })

  it('usa duração e distribuição para estimar uma coleção em G maior', () => {
    const estimate = detectKey(notesFromMidi([
      [67, 1_100], [71, 450], [74, 700], [69, 300], [66, 420], [64, 260], [62, 520], [67, 1_200],
    ]))
    expect(estimate.primary?.label).toBe('G maior')
    expect(estimate.noteCount).toBe(8)
  })

  it('expõe ambiguidade entre relativos quando a evidência não separa modos', () => {
    const estimate = detectKey(notesFromMidi([
      [60, 500], [64, 500], [67, 500], [69, 500], [64, 500], [60, 500],
    ]))
    expect(['ambiguous', 'estimated']).toContain(estimate.status)
    expect(estimate.primary).not.toBeNull()
    expect(estimate.alternatives.length).toBeGreaterThan(0)
  })
})
