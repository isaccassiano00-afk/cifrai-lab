import type { KeyCandidate, KeyEstimate, MelodyNote } from '../types/music'
import { PITCH_CLASS_NAMES, getPitchClass } from './noteUtils'
import { buildPitchClassHistogram } from './pitchClass'

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function pearsonCorrelation(left: number[], right: number[]): number {
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length
  let numerator = 0
  let leftVariance = 0
  let rightVariance = 0
  for (let index = 0; index < left.length; index += 1) {
    const leftDelta = (left[index] ?? 0) - leftMean
    const rightDelta = (right[index] ?? 0) - rightMean
    numerator += leftDelta * rightDelta
    leftVariance += leftDelta * leftDelta
    rightVariance += rightDelta * rightDelta
  }
  const denominator = Math.sqrt(leftVariance * rightVariance)
  return denominator === 0 ? 0 : numerator / denominator
}

function profileForTonic(profile: number[], tonic: number): number[] {
  return Array.from({ length: 12 }, (_, pitchClass) => profile[(pitchClass - tonic + 12) % 12] ?? 0)
}

function modeLabel(tonic: number, mode: 'major' | 'minor'): string {
  return `${PITCH_CLASS_NAMES[tonic] ?? 'C'} ${mode === 'major' ? 'maior' : 'menor'}`
}

export function detectKey(notes: MelodyNote[], windowMs = 30_000): KeyEstimate {
  const windowEnd = notes.reduce((latest, note) => Math.max(latest, note.timestamp + note.durationMs), 0)
  const recent = notes.filter((note) => note.timestamp + note.durationMs >= windowEnd - windowMs)
  const evidenceMs = recent.reduce((sum, note) => sum + note.durationMs, 0)
  if (recent.length < 3 || evidenceMs < 1_200) {
    return { status: 'insufficient', primary: null, alternatives: [], evidenceMs, noteCount: recent.length }
  }

  const histogram = buildPitchClassHistogram(recent)
  const lastPitchClass = getPitchClass(recent.at(-1)?.midi ?? 0)
  const longest = [...recent].sort((a, b) => b.durationMs - a.durationMs)[0]
  const strongestPitchClass = getPitchClass(longest?.midi ?? 0)
  const raw: Array<Omit<KeyCandidate, 'confidence'>> = []

  for (let tonic = 0; tonic < 12; tonic += 1) {
    for (const mode of ['major', 'minor'] as const) {
      const profile = mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE
      const correlation = pearsonCorrelation(histogram, profileForTonic(profile, tonic))
        + (tonic === lastPitchClass ? 0.045 : 0)
        + (tonic === strongestPitchClass ? 0.035 : 0)
      raw.push({ tonic: PITCH_CLASS_NAMES[tonic] ?? 'C', mode, label: modeLabel(tonic, mode), correlation })
    }
  }

  raw.sort((a, b) => b.correlation - a.correlation)
  const exponentials = raw.map((item) => Math.exp(item.correlation * 6.5))
  const total = exponentials.reduce((sum, value) => sum + value, 0)
  const candidates: KeyCandidate[] = raw.map((item, index) => ({
    ...item,
    confidence: total > 0 ? (exponentials[index] ?? 0) / total : 0,
  }))
  const primary = candidates[0] ?? null
  const runnerUp = candidates[1] ?? null

  if (!primary) return { status: 'insufficient', primary: null, alternatives: [], evidenceMs, noteCount: recent.length }

  const primaryTonic = PITCH_CLASS_NAMES.indexOf(primary.tonic as (typeof PITCH_CLASS_NAMES)[number])
  const relativeTonic = primary.mode === 'major' ? (primaryTonic + 9) % 12 : (primaryTonic + 3) % 12
  const relativeMode = primary.mode === 'major' ? 'minor' : 'major'
  const relative = candidates.find((candidate) => candidate.mode === relativeMode
    && PITCH_CLASS_NAMES.indexOf(candidate.tonic as (typeof PITCH_CLASS_NAMES)[number]) === relativeTonic)
  const relativeGap = relative ? primary.correlation - relative.correlation : 1
  const lowSeparation = runnerUp ? primary.correlation - runnerUp.correlation < 0.055 : true
  const ambiguousRelative = relative && relativeGap < 0.09
  const enoughEvidence = evidenceMs >= 3_000 && recent.length >= 5
  const status = !enoughEvidence || lowSeparation || ambiguousRelative ? 'ambiguous' : 'estimated'

  return {
    status,
    primary,
    alternatives: candidates.slice(1, 4),
    ambiguityLabel: ambiguousRelative ? `${primary.label} / ${relative.label}` : undefined,
    evidenceMs,
    noteCount: recent.length,
  }
}
