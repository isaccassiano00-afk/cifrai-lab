const NOTE_TO_PITCH_CLASS: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
  'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
}
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm'])

export interface ParsedChord {
  root: string
  rootPitchClass: number
  suffix: string
  bass: string | null
  bassPitchClass: number | null
}

export function parseChord(symbol: string): ParsedChord {
  const match = /^([A-G](?:#|b)?)([^/]*?)(?:\/([A-G](?:#|b)?))?$/.exec(symbol.trim())
  if (!match) throw new Error(`Acorde inválido: ${symbol}`)
  const root = match[1] ?? ''
  const bass = match[3] ?? null
  const rootPitchClass = NOTE_TO_PITCH_CLASS[root]
  const bassPitchClass: number | null = bass ? (NOTE_TO_PITCH_CLASS[bass] ?? null) : null
  if (rootPitchClass === undefined || (bass && bassPitchClass === null)) throw new Error(`Acorde inválido: ${symbol}`)
  return { root, rootPitchClass, suffix: match[2] ?? '', bass, bassPitchClass }
}

export function preferFlatsForKey(key: string): boolean {
  return key.includes('b') || FLAT_KEYS.has(key.replace(/\s+(major|minor|maior|menor)$/i, ''))
}

export function pitchClassName(pitchClass: number, preferFlats: boolean): string {
  const names = preferFlats ? FLATS : SHARPS
  return names[((pitchClass % 12) + 12) % 12] ?? 'C'
}

export function transposePitchName(note: string, semitones: number, targetKey = 'C'): string {
  const pitchClass = NOTE_TO_PITCH_CLASS[note]
  if (pitchClass === undefined) throw new Error(`Nota inválida: ${note}`)
  return pitchClassName(pitchClass + semitones, preferFlatsForKey(targetKey))
}

export function transposeChord(symbol: string, semitones: number, targetKey = 'C'): string {
  const parsed = parseChord(symbol)
  const root = pitchClassName(parsed.rootPitchClass + semitones, preferFlatsForKey(targetKey))
  const bass = parsed.bassPitchClass === null ? '' : `/${pitchClassName(parsed.bassPitchClass + semitones, preferFlatsForKey(targetKey))}`
  return `${root}${parsed.suffix}${bass}`
}

export function transposeKeyName(key: string, semitones: number): string {
  const match = /^([A-G](?:#|b)?)/.exec(key.trim())
  if (!match) return key
  const tonic = match[1] ?? 'C'
  const pitchClass = NOTE_TO_PITCH_CLASS[tonic]
  if (pitchClass === undefined) return key
  const targetPitchClass = pitchClass + semitones
  const roughSharpName = pitchClassName(targetPitchClass, false)
  const preferFlats = preferFlatsForKey(key) || ['D#', 'G#', 'A#'].includes(roughSharpName)
  return pitchClassName(targetPitchClass, preferFlats)
}

export function chordPitchClasses(symbol: string): number[] {
  const parsed = parseChord(symbol)
  const suffix = parsed.suffix.toLowerCase()
  let intervals = [0, 4, 7]
  if (suffix.startsWith('m') && !suffix.startsWith('maj')) intervals = [0, 3, 7]
  if (suffix.includes('dim') || suffix.includes('°')) intervals = [0, 3, 6]
  if (suffix.includes('aug') || suffix.includes('+')) intervals = [0, 4, 8]
  if (suffix.includes('sus2')) intervals = [0, 2, 7]
  else if (suffix.includes('sus')) intervals = [0, 5, 7]
  if (/maj7/i.test(parsed.suffix)) intervals.push(11)
  else if (/7/.test(parsed.suffix)) intervals.push(10)
  if (/6/.test(parsed.suffix)) intervals.push(9)
  if (/9|add9|add2/.test(parsed.suffix)) intervals.push(2)
  return [...new Set(intervals.map((interval) => (parsed.rootPitchClass + interval) % 12))]
}
