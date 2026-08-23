import { describe, expect, it } from 'vitest'
import { midiSequenceToSongEvents } from '../../library/models/songFactory'
import { createTechnicalDataset } from '../../library/testDataset'
import { evaluateMelodyGuard, reharmonizeVersion } from './reharmonizer'

describe('Melody Guard e rearmonizador', () => {
  it('classifica acorde compatível e conflito de semitom', () => {
    expect(evaluateMelodyGuard('C', midiSequenceToSongEvents([60, 64, 67], [1, 1, 1], 90)).rating).toBe('SAFE')
    expect(evaluateMelodyGuard('C', midiSequenceToSongEvents([61], [1], 90)).rating).toBe('CONFLICT')
  })

  it('nunca retorna proposta CONFLICT automaticamente', () => {
    const version = createTechnicalDataset()[0]!.versions[0]!
    const suggestions = reharmonizeVersion(version, 'advanced')
    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions.every((item) => item.guard.rating !== 'CONFLICT')).toBe(true)
  })
})
