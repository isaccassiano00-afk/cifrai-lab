import type { Song, SongVersion } from '../../types/song'
import { parseChord } from '../../music/harmony/chordParser'

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function validateVersion(value: unknown): SongVersion {
  if (!value || typeof value !== 'object') throw new Error('Versão musical inválida.')
  const version = value as SongVersion
  if (typeof version.id !== 'string' || typeof version.songId !== 'string' || typeof version.versionName !== 'string') {
    throw new Error('A versão precisa de id, songId e versionName.')
  }
  if (!Array.isArray(version.melody) || version.melody.length < 4) throw new Error('A versão precisa de pelo menos quatro eventos melódicos.')
  version.melody.forEach((event, index) => {
    if (!event || !isFiniteNumber(event.midi) || !isFiniteNumber(event.startBeat) || !isFiniteNumber(event.durationBeats)) {
      throw new Error(`Evento melódico ${index + 1} inválido.`)
    }
  })
  if (!Array.isArray(version.harmony) || !Array.isArray(version.sections)) throw new Error('Harmonia ou seções inválidas.')
  version.harmony.forEach((event, index) => {
    if (!event || typeof event.chord !== 'string') throw new Error(`Acorde ${index + 1} inválido: informe um símbolo musical.`)
    try { parseChord(event.chord) }
    catch { throw new Error(`Acorde ${index + 1} inválido: ${event.chord}`) }
  })
  return version
}

export function validateSong(value: unknown): Song {
  if (!value || typeof value !== 'object') throw new Error('Arquivo de música inválido.')
  const song = value as Song
  if (typeof song.id !== 'string' || typeof song.title !== 'string' || !song.title.trim()) throw new Error('A música precisa de id e título.')
  if (!Array.isArray(song.versions) || !song.versions.length) throw new Error('A música precisa de pelo menos uma versão.')
  const versions = song.versions.map(validateVersion)
  return {
    ...song,
    versions,
    metadata: {
      source: song.metadata?.source ?? 'user',
      tags: Array.isArray(song.metadata?.tags) ? song.metadata.tags.filter((tag): tag is string => typeof tag === 'string') : [],
      ...(typeof song.metadata?.license === 'string' ? { license: song.metadata.license } : {}),
      ...(typeof song.metadata?.notes === 'string' ? { notes: song.metadata.notes } : {}),
    },
    offlineAvailable: song.offlineAvailable ?? true,
    savedReharmonizations: Array.isArray(song.savedReharmonizations) ? song.savedReharmonizations : [],
    createdAt: typeof song.createdAt === 'string' ? song.createdAt : new Date().toISOString(),
    updatedAt: typeof song.updatedAt === 'string' ? song.updatedAt : new Date().toISOString(),
  }
}
