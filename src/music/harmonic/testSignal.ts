import { chordPitchClasses } from '../harmony/chordParser'

export interface SyntheticChord { chord: string; durationSeconds: number }

export function createSyntheticChordProgression(progression: SyntheticChord[], sampleRate = 22_050): Float32Array {
  const total = progression.reduce((sum, item) => sum + Math.round(item.durationSeconds * sampleRate), 0)
  const output = new Float32Array(total)
  let offset = 0
  for (const item of progression) {
    const length = Math.round(item.durationSeconds * sampleRate)
    const pitchClasses = chordPitchClasses(item.chord)
    for (let index = 0; index < length; index += 1) {
      const envelope = Math.min(1, index / (sampleRate * 0.015), (length - index) / (sampleRate * 0.03))
      let sample = 0
      pitchClasses.forEach((pitchClass, voice) => {
        const midi = 48 + pitchClass + (pitchClass < (pitchClasses[0] ?? 0) ? 12 : 0) + (voice === 0 ? -12 : 0)
        const frequency = 440 * 2 ** ((midi - 69) / 12)
        sample += Math.sin(2 * Math.PI * frequency * index / sampleRate) * 0.7
        sample += Math.sin(4 * Math.PI * frequency * index / sampleRate) * 0.18
      })
      output[offset + index] = sample / Math.max(1, pitchClasses.length) * envelope * 0.72
    }
    offset += length
  }
  return output
}
