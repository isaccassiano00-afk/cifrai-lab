import { describe, expect, it } from 'vitest'
import { analyzeSamples, createSyntheticMelody } from './offlineAnalyzer'

describe('pipeline offline', () => {
  it('transforma a melodia sintética em eventos estáveis', async () => {
    const sampleRate = 48_000
    const result = await analyzeSamples(createSyntheticMelody(undefined, sampleRate), sampleRate)
    expect(result.notes.length).toBeGreaterThanOrEqual(6)
    expect(result.notes.slice(0, 3).map((note) => note.note)).toEqual(['G4', 'A4', 'B4'])
    expect(result.keyEstimate.primary?.label).toBe('G maior')
    expect(result.metrics.framesProcessed).toBeGreaterThan(50)
  })
})
