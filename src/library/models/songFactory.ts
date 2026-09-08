import { getPitchClass, midiToFrequency, midiToNoteParts } from '../../music/noteUtils'
import { validateSong } from '../validators/songValidator'
import type { MelodyNote } from '../../types/music'
import type {
  HarmonyEvent,
  MusicalMode,
  SectionType,
  Song,
  SongMelodyEvent,
  SongSection,
  SongSource,
  SongVersion,
  TimeSignature,
} from '../../types/song'

const id = (prefix: string) => `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`

export function melodyNotesToSongEvents(
  notes: MelodyNote[],
  bpm: number,
  source: SongMelodyEvent['source'] = 'microphone',
): SongMelodyEvent[] {
  const millisecondsPerBeat = 60_000 / Math.max(1, bpm)
  const origin = notes[0]?.timestamp ?? 0
  return notes.map((note) => ({
    id: id('melody'),
    startMs: note.timestamp - origin,
    endMs: note.timestamp - origin + note.durationMs,
    durationMs: note.durationMs,
    startBeat: (note.timestamp - origin) / millisecondsPerBeat,
    durationBeats: Math.max(0.0625, note.durationMs / millisecondsPerBeat),
    midi: note.midi,
    pitchClass: getPitchClass(note.midi),
    noteName: note.noteName,
    octave: note.octave,
    meanFrequency: note.averageFrequency,
    meanCents: note.averageCents,
    confidence: note.confidence,
    source,
  }))
}

export function midiSequenceToSongEvents(
  midi: number[],
  durationsBeats: number[],
  bpm: number,
  source: SongMelodyEvent['source'] = 'manual',
): SongMelodyEvent[] {
  const millisecondsPerBeat = 60_000 / Math.max(1, bpm)
  let startBeat = 0
  return midi.map((value, index) => {
    const roundedMidi = Math.round(value)
    const durationBeats = Math.max(0.0625, durationsBeats[index] ?? 1)
    const parts = midiToNoteParts(roundedMidi)
    const event: SongMelodyEvent = {
      id: id('melody'),
      startMs: startBeat * millisecondsPerBeat,
      endMs: (startBeat + durationBeats) * millisecondsPerBeat,
      durationMs: durationBeats * millisecondsPerBeat,
      startBeat,
      durationBeats,
      midi: roundedMidi,
      pitchClass: getPitchClass(roundedMidi),
      noteName: parts.noteName,
      octave: parts.octave,
      meanFrequency: midiToFrequency(roundedMidi),
      meanCents: 0,
      confidence: 1,
      source,
    }
    startBeat += durationBeats
    return event
  })
}

export function createSections(
  melodyLength: number,
  totalBeats: number,
  definitions: Array<{ name: string; type: SectionType; startEventIndex: number; endEventIndex: number }> = [],
): SongSection[] {
  const fallback = [{ name: 'Música', type: 'other' as const, startEventIndex: 0, endEventIndex: Math.max(0, melodyLength - 1) }]
  return (definitions.length ? definitions : fallback).map((section) => ({
    id: id('section'),
    ...section,
    startBeat: totalBeats * (section.startEventIndex / Math.max(1, melodyLength)),
    endBeat: totalBeats * ((section.endEventIndex + 1) / Math.max(1, melodyLength)),
  }))
}

export interface CreateSongInput {
  title: string
  artist?: string
  composer?: string
  canonicalKey: string
  mode: MusicalMode
  bpmReference: number
  timeSignature?: TimeSignature
  melody: SongMelodyEvent[]
  harmony?: HarmonyEvent[]
  sections?: SongSection[]
  source?: SongSource
  license?: string
  notes?: string
  versionName?: string
  validated?: boolean
  songId?: string
  versionId?: string
}

export function createSong(input: CreateSongInput): Song {
  const title = input.title.trim()
  if (!title) throw new Error('A música precisa de um título.')
  if (input.melody.length < 4) throw new Error('A versão precisa de pelo menos quatro eventos melódicos.')
  const now = new Date().toISOString()
  const songId = input.songId ?? id('song')
  const timeSignature = input.timeSignature ?? { beats: 4, beatUnit: 4 }
  const totalBeats = input.melody.reduce((maximum, event) => Math.max(maximum, event.startBeat + event.durationBeats), 0)
  const version: SongVersion = {
    id: input.versionId ?? id('version'),
    songId,
    versionName: input.versionName?.trim() || 'Versão principal',
    canonicalKey: input.canonicalKey,
    mode: input.mode,
    bpmReference: input.bpmReference,
    timeSignature,
    melody: input.melody,
    harmony: input.harmony ?? [],
    sections: input.sections?.length ? input.sections : createSections(input.melody.length, totalBeats),
    tempoMap: [{ beat: 0, bpm: input.bpmReference }],
    validated: input.validated ?? false,
    validationNotes: input.validated ? 'Referência marcada como revisada no cadastro.' : 'Requer revisão musical antes de uso como referência oficial.',
    createdAt: now,
  }
  return validateSong({
    id: songId,
    title,
    ...(input.artist?.trim() ? { artist: input.artist.trim() } : {}),
    ...(input.composer?.trim() ? { composer: input.composer.trim() } : {}),
    canonicalKey: input.canonicalKey,
    mode: input.mode,
    bpmReference: input.bpmReference,
    timeSignature,
    metadata: {
      source: input.source ?? 'user',
      ...(input.license?.trim() ? { license: input.license.trim() } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      tags: [],
    },
    versions: [version],
    offlineAvailable: true,
    savedReharmonizations: [],
    createdAt: now,
    updatedAt: now,
  })
}
