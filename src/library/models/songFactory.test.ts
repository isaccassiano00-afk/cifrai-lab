import { describe, expect, it } from 'vitest'
import { validateSong } from '../validators/songValidator'
import { createSong, midiSequenceToSongEvents } from './songFactory'

describe('modelo estruturado de música', () => {
  it('cria Song/SongVersion com timeline musical e proveniência', () => {
    const song = createSong({ title: 'Teste próprio', canonicalKey: 'F', mode: 'major', bpmReference: 80, melody: midiSequenceToSongEvents([65,67,69,70], [1,1,1,2], 80), source: 'user' })
    expect(song.versions[0]?.melody[0]).toMatchObject({ startMs: 0, midi: 65, pitchClass: 5, noteName: 'F', octave: 4 })
    expect(validateSong(song).title).toBe('Teste próprio')
  })
})
