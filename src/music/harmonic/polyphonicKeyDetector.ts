import { pitchClassName } from '../harmony/chordParser'
import type { HarmonicFrame, PolyphonicKeyCandidate, PolyphonicKeyEstimate } from '../../types/harmonicAnalysis'

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function correlation(left: number[], right: number[]): number {
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length
  let numerator = 0
  let leftSquare = 0
  let rightSquare = 0
  for (let index = 0; index < left.length; index += 1) {
    const a = (left[index] ?? 0) - leftMean
    const b = (right[index] ?? 0) - rightMean
    numerator += a * b
    leftSquare += a * a
    rightSquare += b * b
  }
  return numerator / Math.max(1e-9, Math.sqrt(leftSquare * rightSquare))
}

function rotate(profile: number[], tonic: number): number[] {
  return Array.from({ length: 12 }, (_, pitchClass) => profile[(pitchClass - tonic + 12) % 12] ?? 0)
}

export function detectPolyphonicKey(frames: HarmonicFrame[]): PolyphonicKeyEstimate {
  const aggregate = Array<number>(12).fill(0)
  let evidence = 0
  let activeDurationMs = 0
  for (const frame of frames) {
    if (!Number.isFinite(frame.rms) || frame.rms < 0.004 || !Number.isFinite(frame.durationMs) || frame.durationMs <= 0) continue
    if (frame.hpcp.length !== 12 || frame.hpcp.some((value) => !Number.isFinite(value) || value < 0)) continue
    const norm = Math.hypot(...frame.hpcp)
    if (norm < 1e-9) continue
    const weight = Math.min(1, frame.rms * 16) * frame.durationMs
    frame.hpcp.forEach((value, pitchClass) => { aggregate[pitchClass] = (aggregate[pitchClass] ?? 0) + value / norm * weight })
    evidence += weight
    activeDurationMs += frame.durationMs
  }
  if (evidence < 1200 || activeDurationMs < 2000) return { status: 'insufficient', primary: null, alternatives: [], ambiguityLabel: null }
  const scored: Array<Omit<PolyphonicKeyCandidate, 'confidence'>> = []
  for (let tonic = 0; tonic < 12; tonic += 1) {
    scored.push({ tonic: pitchClassName(tonic, false), tonicPitchClass: tonic, mode: 'major', label: `${pitchClassName(tonic, false)} maior`, score: correlation(aggregate, rotate(MAJOR, tonic)) })
    scored.push({ tonic: pitchClassName(tonic, false), tonicPitchClass: tonic, mode: 'minor', label: `${pitchClassName(tonic, false)} menor`, score: correlation(aggregate, rotate(MINOR, tonic)) })
  }
  scored.sort((left, right) => right.score - left.score)
  const maximum = scored[0]?.score ?? 0
  const exponentials = scored.map((candidate) => Math.exp((candidate.score - maximum) * 5))
  const total = exponentials.reduce((sum, value) => sum + value, 0)
  const candidates = scored.map((candidate, index) => ({ ...candidate, confidence: exponentials[index]! / Math.max(1e-9, total) }))
  const primary = candidates[0] ?? null
  const second = candidates[1] ?? null
  const margin = (primary?.score ?? 0) - (second?.score ?? 0)
  const strongestClass = Math.max(...aggregate)
  const supportedPitchClasses = aggregate.filter((value) => value >= strongestClass * .33).length
  // A stable isolated chord can correlate strongly with a key profile without
  // establishing a tonal center. Require changing harmonic evidence as well.
  const harmonicDiversity = 1 - Math.min(1, Math.hypot(...aggregate) / evidence)
  const ambiguous = !primary || primary.score < 0.34 || margin < 0.055 || supportedPitchClasses < 4 || harmonicDiversity < .01
  return {
    status: ambiguous ? 'ambiguous' : 'estimated',
    primary,
    alternatives: candidates.slice(1, 4),
    ambiguityLabel: ambiguous && primary && second ? `${primary.label} / ${second.label}` : null,
  }
}
