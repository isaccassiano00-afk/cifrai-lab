import type { ChordCandidate, HarmonicFrame } from '../../types/harmonicAnalysis'

function transitionCost(previous: ChordCandidate, next: ChordCandidate): number {
  if (previous.chord === next.chord) return 0
  if (previous.rootPitchClass === next.rootPitchClass && previous.quality === next.quality) return 0.018
  if (previous.quality === 'none' || next.quality === 'none') return 0.16
  const rootDistance = Math.min(
    Math.abs((previous.rootPitchClass ?? 0) - (next.rootPitchClass ?? 0)),
    12 - Math.abs((previous.rootPitchClass ?? 0) - (next.rootPitchClass ?? 0)),
  )
  return 0.12 + rootDistance * 0.008 + (previous.rootPitchClass === next.rootPitchClass ? 0.02 : 0)
}

export function smoothChordFrames(frames: HarmonicFrame[]): HarmonicFrame[] {
  if (!frames.length) return []
  const costs: number[][] = []
  const backtrack: number[][] = []
  costs[0] = frames[0]!.candidates.map((candidate) => -candidate.score)
  backtrack[0] = frames[0]!.candidates.map(() => -1)
  for (let frameIndex = 1; frameIndex < frames.length; frameIndex += 1) {
    const current = frames[frameIndex]!
    const previous = frames[frameIndex - 1]!
    costs[frameIndex] = current.candidates.map((candidate) => {
      let best = Number.POSITIVE_INFINITY
      let bestIndex = 0
      previous.candidates.forEach((prior, priorIndex) => {
        const cost = costs[frameIndex - 1]![priorIndex]! + transitionCost(prior, candidate) - candidate.score
        if (cost < best) { best = cost; bestIndex = priorIndex }
      })
      backtrack[frameIndex] ??= []
      backtrack[frameIndex]![current.candidates.indexOf(candidate)] = bestIndex
      return best
    })
  }
  let selected = costs.at(-1)!.reduce((best, value, index, all) => value < all[best]! ? index : best, 0)
  const path = Array<number>(frames.length)
  for (let index = frames.length - 1; index >= 0; index -= 1) {
    path[index] = selected
    selected = backtrack[index]![selected] ?? 0
  }
  return frames.map((frame, index) => {
    const candidate = frame.candidates[path[index]!] ?? frame.candidates[0]!
    return { ...frame, selectedChord: candidate.chord, confidence: candidate.confidence }
  })
}
