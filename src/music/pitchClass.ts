import type { MelodyNote } from '../types/music'
import { getPitchClass } from './noteUtils'

export function buildPitchClassHistogram(notes: MelodyNote[]): number[] {
  const histogram = Array.from({ length: 12 }, () => 0)
  for (const note of notes) {
    const pitchClass = getPitchClass(note.midi)
    const durationWeight = Math.max(80, note.durationMs)
    const confidenceWeight = Math.max(0.1, note.confidence)
    histogram[pitchClass] = (histogram[pitchClass] ?? 0) + durationWeight * confidenceWeight
  }
  const sum = histogram.reduce((total, value) => total + value, 0)
  return sum > 0 ? histogram.map((value) => value / sum) : histogram
}

export function intervalSequence(notes: MelodyNote[]): number[] {
  const intervals: number[] = []
  for (let index = 1; index < notes.length; index += 1) {
    intervals.push((notes[index]?.midi ?? 0) - (notes[index - 1]?.midi ?? 0))
  }
  return intervals
}

export function pitchContour(notes: MelodyNote[]): Array<-1 | 0 | 1> {
  return intervalSequence(notes).map((interval) => interval === 0 ? 0 : interval > 0 ? 1 : -1)
}
