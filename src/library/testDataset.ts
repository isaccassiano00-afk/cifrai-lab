import type { HarmonyEvent, Song, SongSection } from '../types/song'
import { createSong, createSections, midiSequenceToSongEvents } from './models/songFactory'

function harmony(chords: string[], sectionIds: string[], beatsPerChord = 4): HarmonyEvent[] {
  return chords.map((chord, index) => ({
    id: `technical-harmony-${index}`,
    chord,
    startBeat: index * beatsPerChord,
    durationBeats: beatsPerChord,
    startEventIndex: index * 2,
    endEventIndex: index * 2 + 1,
    sectionId: sectionIds[Math.min(sectionIds.length - 1, Math.floor(index / Math.max(1, chords.length / sectionIds.length)))],
  }))
}

export function createTechnicalDataset(): Song[] {
  const melody = midiSequenceToSongEvents(
    [60, 62, 64, 67, 64, 62, 60, 64, 65, 67, 72, 67, 65, 64, 62, 60],
    Array.from({ length: 16 }, (_, index) => index % 4 === 3 ? 2 : 1),
    88,
    'synthetic',
  )
  const totalBeats = melody.reduce((maximum, event) => Math.max(maximum, event.startBeat + event.durationBeats), 0)
  const sectionDefs = [
    { name: 'Verse', type: 'verse' as const, startEventIndex: 0, endEventIndex: 7 },
    { name: 'Chorus', type: 'chorus' as const, startEventIndex: 8, endEventIndex: 15 },
  ]
  const sections: SongSection[] = createSections(melody.length, totalBeats, sectionDefs)
  const song = createSong({
    title: 'Sequência técnica C',
    artist: 'Dataset local',
    composer: 'Gerada para testes',
    canonicalKey: 'C',
    mode: 'major',
    bpmReference: 88,
    melody,
    harmony: harmony(['C', 'G/B', 'Am7', 'F', 'C/E', 'Dm7', 'G7', 'C'], sections.map((section) => section.id)),
    sections,
    source: 'test-generated',
    license: 'CC0 — sequência sintética criada no projeto',
    validated: true,
    versionName: 'Fixture end-to-end',
    songId: 'technical-song-c',
    versionId: 'technical-version-c',
  })
  return [song]
}
