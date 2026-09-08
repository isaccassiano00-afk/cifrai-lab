import { afterEach, describe, expect, it, vi } from 'vitest'
import { importSongsFromJson } from '../importers/jsonSongImporter'
import { createSong, midiSequenceToSongEvents } from '../models/songFactory'
import { openCifraiDatabase } from '../../storage/database'
import { saveSong, saveSongs } from '../../storage/songStore'
import { validateSong } from './songValidator'

vi.mock('../../storage/database', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../storage/database')>(), openCifraiDatabase: vi.fn(),
}))

function input(chord: string) {
  return { title: 'Harmonia própria', canonicalKey: 'C', mode: 'major' as const, bpmReference: 90,
    melody: midiSequenceToSongEvents([60, 62, 64, 67], [1, 1, 1, 1], 90),
    harmony: [{ id: 'chord-1', chord, startBeat: 0, durationBeats: 4, startEventIndex: 0, endEventIndex: 3 }],
  }
}

afterEach(() => vi.clearAllMocks())

describe('símbolos harmônicos na biblioteca', () => {
  it.each(['INVALIDO', 'H7', 'C/H', '', 'C/G/Am'])('rejeita %s na criação e importação', (chord) => {
    expect(() => createSong(input(chord))).toThrow('Acorde 1 inválido')
    const song = createSong(input('C'))
    song.versions[0]!.harmony[0]!.chord = chord
    expect(() => validateSong(song)).toThrow('Acorde 1 inválido')
    expect(() => importSongsFromJson(JSON.stringify(song))).toThrow('Acorde 1 inválido')
  })

  it('recusa gravação de símbolo inválido antes de abrir o IndexedDB', async () => {
    const song = createSong(input('C'))
    song.versions[0]!.harmony[0]!.chord = 'INVALIDO'
    await expect(saveSong(song)).rejects.toThrow('Acorde 1 inválido')
    await expect(saveSongs([createSong(input('Dm')), song])).rejects.toThrow('Acorde 1 inválido')
    expect(openCifraiDatabase).not.toHaveBeenCalled()
  })

  it.each(['Cmaj9(#11)/E', 'F#m7(b5)/A', 'Bb13(b9)', 'G7alt', 'Cadd9', 'Ebsus4/Bb'])('preserva extensão e inversão válidas: %s', (chord) => {
    const created = createSong(input(chord))
    const imported = importSongsFromJson(JSON.stringify(created))[0]!
    expect(imported.versions[0]!.harmony[0]!.chord).toBe(chord)
  })
})
