import { describe, expect, it } from 'vitest'
import { createTechnicalDataset } from '../../library/testDataset'
import { melodyNotesFromMidi, normalizeMelodyEvents } from '../../melody/melodyRepresentation'
import { ProgressiveSongRecognizer } from './songRecognitionEngine'

function recognize(midi: number[], durations: number[] = [] ) {
  const engine = new ProgressiveSongRecognizer()
  engine.setLibrary(createTechnicalDataset())
  const query = normalizeMelodyEvents(melodyNotesFromMidi(midi, durations))
  engine.evaluate(query)
  return engine.evaluate(query)
}

describe('ProgressiveSongRecognizer', () => {
  it('reconhece fragmento no meio, transposto e mais lento', () => {
    const result = recognize([71, 69, 67, 71, 72, 74, 79, 74], Array(8).fill(900))
    expect(result.status).toBe('recognized')
    expect(result.locked?.songId).toBe('technical-song-c')
    expect(result.locked?.transposition).toBe(7)
    expect(result.locked?.performanceKey).toBe('G')
  })

  it('tolera uma nota omitida e erro de semitom sem igualdade rígida', () => {
    const result = recognize([60, 62, 65, 64, 62, 60, 64, 65])
    expect(result.candidates[0]?.songId).toBe('technical-song-c')
    expect(result.candidates[0]?.alignmentScore).toBeGreaterThan(0.6)
  })

  it('não identifica com informação curta', () => {
    const result = recognize([60, 62, 64])
    expect(result.status).toBe('insufficient')
    expect(result.locked).toBeNull()
  })
})
