import { parseChord } from '../harmony/chordParser'
import { parseDetectedChord } from './chordVocabulary'

const HARTE_QUALITIES: Record<string, string> = { maj: 'major', min: 'minor', dim: 'diminished', aug: 'augmented', sus2: 'sus2', sus4: 'sus4', '7': '7', maj7: 'maj7', min7: 'm7', maj6: '6', min6: 'm6', dim7: 'dim7', hdim7: 'm7b5', '9': '9', maj9: 'maj9', min9: 'm9', '11': '11', min11: 'm11', '13': '13', maj13: 'maj13', min13: 'm13' }
const DEGREE_SEMITONES = [0, 2, 4, 5, 7, 9, 11]

/** Preserve unsupported reference extensions instead of silently reducing them to easy triads. */
export function parseGoldenChord(chord: string): { rootPitchClass: number | null; bassPitchClass: number | null; quality: string } {
  if (!chord.includes(':')) {
    const parsed = parseDetectedChord(chord)
    return { rootPitchClass: parsed.rootPitchClass, bassPitchClass: parsed.bassPitchClass, quality: parsed.quality }
  }
  const match = /^([A-G](?:#|b)?):([a-z0-9]+)(?:\(([*]?[b#]?(?:[1-9]|1[0-3])(?:,[*]?[b#]?(?:[1-9]|1[0-3]))*)\))?(?:\/([b#]?)([1-7]))?$/.exec(chord)
  if (!match || !HARTE_QUALITIES[match[2]!]) throw new Error(`Acorde de referência inválido: ${chord}`)
  const rootPitchClass = parseChord(match[1]!).rootPitchClass
  const bassPitchClass = match[5] ? (rootPitchClass + DEGREE_SEMITONES[Number(match[5]) - 1]! + (match[4] === 'b' ? -1 : match[4] === '#' ? 1 : 0) + 12) % 12 : null
  const modifiers = match[3] ? `(${match[3].split(',').sort().join(',')})` : ''
  return { rootPitchClass, bassPitchClass, quality: `${HARTE_QUALITIES[match[2]!]}${modifiers}` }
}
