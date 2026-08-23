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

export function noteNameToMidi(note: string): number {
  const match = /^([A-G])(#|b)?(-?\d+)$/.exec(note.trim())
  if (!match) throw new Error(`Nota inválida: ${note}`)
  const natural = match[1] ?? 'C'
  const accidental = match[2] ?? ''
  const octave = Number(match[3])
  const naturalPitchClasses: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  const accidentalOffset = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0
  return (octave + 1) * 12 + (naturalPitchClasses[natural] ?? 0) + accidentalOffset
}

export function transposeNote(note: string, semitones: number): string {
  const midi = noteNameToMidi(note)
  return midiToNoteParts(transposeMidi(midi, semitones)).note
}

export function getPitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12
}

export const PITCH_CLASS_NAMES = [...SHARP_NAMES]
