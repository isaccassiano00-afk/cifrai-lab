const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export const DEFAULT_REFERENCE_A4 = 440

export function frequencyToMidi(frequency: number, referenceA4 = DEFAULT_REFERENCE_A4): number {
  if (frequency <= 0 || referenceA4 <= 0) return Number.NaN
  return 69 + 12 * Math.log2(frequency / referenceA4)
}

export function midiToFrequency(midi: number, referenceA4 = DEFAULT_REFERENCE_A4): number {
  return referenceA4 * 2 ** ((midi - 69) / 12)
}

export function midiToNoteParts(midi: number): { noteName: string; octave: number; note: string } {
  const rounded = Math.round(midi)
  const pitchClass = ((rounded % 12) + 12) % 12
  const noteName = SHARP_NAMES[pitchClass] ?? 'C'
  const octave = Math.floor(rounded / 12) - 1
  return { noteName, octave, note: `${noteName}${octave}` }
}

export function centsFromFrequency(
  observedFrequency: number,
  targetFrequency: number,
): number {
  if (observedFrequency <= 0 || targetFrequency <= 0) return Number.NaN
  return 1200 * Math.log2(observedFrequency / targetFrequency)
}

export function frequencyToMusicalPitch(frequency: number, referenceA4 = DEFAULT_REFERENCE_A4) {
  const exactMidi = frequencyToMidi(frequency, referenceA4)
  const midi = Math.round(exactMidi)
  const theoreticalFrequency = midiToFrequency(midi, referenceA4)
  return {
    midi,
    ...midiToNoteParts(midi),
    theoreticalFrequency,
    cents: centsFromFrequency(frequency, theoreticalFrequency),
  }
}

export function transposeMidi(midi: number, semitones: number): number {
  return midi + semitones
}

export function transposeNote(note: string, semitones: number): string {
  const match = /^([A-G])(#|b)?(-?\d+)$/.exec(note)
  if (!match) throw new Error(`Nota inválida: ${note}`)
  const natural = match[1] ?? 'C'
  const accidental = match[2] ?? ''
  const octave = Number(match[3])
  const flatMap: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' }
  const normalized = flatMap[`${natural}${accidental}`] ?? `${natural}${accidental}`
  const pitchClass = SHARP_NAMES.indexOf(normalized as (typeof SHARP_NAMES)[number])
  if (pitchClass < 0) throw new Error(`Nota inválida: ${note}`)
  const midi = (octave + 1) * 12 + pitchClass
  return midiToNoteParts(transposeMidi(midi, semitones)).note
}

export function getPitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12
}

export const PITCH_CLASS_NAMES = [...SHARP_NAMES]
