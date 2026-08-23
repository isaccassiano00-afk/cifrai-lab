import type { MelodySequence } from '../../types/melodyMatching'

export interface MelodyFingerprint {
  intervals: number[]
  contour: string
  rhythmRatios: number[]
  ngrams: string[]
  hash: string
}

function intervalToken(interval: number): string {
  const clamped = Math.max(-12, Math.min(12, Math.round(interval)))
  return clamped > 0 ? `+${clamped}` : `${clamped}`
}

function rhythmToken(value: number): string {
  return `${Math.round(Math.max(0.25, Math.min(4, value)) * 4) / 4}`
}

export function createMelodyFingerprint(sequence: MelodySequence, ngramSize = 3): MelodyFingerprint {
  const intervals = sequence.intervals.map((value) => Math.max(-12, Math.min(12, Math.round(value))))
  const rhythmRatios = sequence.normalizedDurations.slice(1).map((duration, index) => {
    const previous = sequence.normalizedDurations[index] ?? 1
    return duration / Math.max(0.01, previous)
  })
  const tokens = intervals.map((interval, index) => `${intervalToken(interval)}:${rhythmToken(rhythmRatios[index] ?? 1)}`)
  const ngrams: string[] = []
  for (let index = 0; index <= tokens.length - ngramSize; index += 1) ngrams.push(tokens.slice(index, index + ngramSize).join('|'))
  return {
    intervals,
    contour: sequence.contour.map((item) => item === 'up' ? 'U' : item === 'down' ? 'D' : 'S').join(''),
    rhythmRatios,
    ngrams,
    hash: tokens.join(','),
  }
}

export function fingerprintSimilarity(left: MelodyFingerprint, right: MelodyFingerprint): number {
  const leftSet = new Set(left.ngrams)
  const rightSet = new Set(right.ngrams)
  if (!leftSet.size || !rightSet.size) {
    const length = Math.min(left.intervals.length, right.intervals.length)
    if (!length) return 0
    let same = 0
    for (let index = 0; index < length; index += 1) if (left.intervals[index] === right.intervals[index]) same += 1
    return same / Math.max(left.intervals.length, right.intervals.length)
  }
  let intersection = 0
  leftSet.forEach((token) => { if (rightSet.has(token)) intersection += 1 })
  return intersection / (leftSet.size + rightSet.size - intersection)
}
