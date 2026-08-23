import type { MelodyMatchResult, MelodySequence } from '../types/melodyMatching'

export interface TranspositionEstimate {
  semitones: number
  confidence: number
  inlierCount: number
  totalCount: number
  weightedMeanCents: number
}

function weightedMedian(values: Array<{ value: number; weight: number }>): number {
  if (!values.length) return 0
  const sorted = [...values].sort((left, right) => left.value - right.value)
  const total = sorted.reduce((sum, item) => sum + item.weight, 0)
  let sum = 0
  for (const item of sorted) {
    sum += item.weight
    if (sum >= total / 2) return item.value
  }
  return sorted.at(-1)?.value ?? 0
}

export function detectAlignedTransposition(
  query: MelodySequence,
  reference: MelodySequence,
  match: MelodyMatchResult,
): TranspositionEstimate {
  const differences = match.alignmentPairs.flatMap((pair) => {
    const queryEvent = query.events[pair.queryIndex]
    const referenceEvent = reference.events[pair.referenceIndex]
    if (!queryEvent || !referenceEvent) return []
    return [{
      value: queryEvent.midi - referenceEvent.midi,
      weight: Math.max(0.05, Math.min(queryEvent.confidence, referenceEvent.confidence) * (1 - Math.min(1, pair.cost))),
      cents: (query.normalizedEvents[pair.queryIndex]?.averageCents ?? 0) - (reference.normalizedEvents[pair.referenceIndex]?.averageCents ?? 0),
    }]
  })
  const preliminary = weightedMedian(differences)
  const inliers = differences.filter((item) => Math.abs(item.value - preliminary) <= 1)
  const semitones = Math.round(weightedMedian(inliers.length ? inliers : differences))
  const totalWeight = differences.reduce((sum, item) => sum + item.weight, 0)
  const inlierWeight = inliers.reduce((sum, item) => sum + item.weight, 0)
  const weightedMeanCents = inlierWeight
    ? inliers.reduce((sum, item) => sum + item.cents * item.weight, 0) / inlierWeight
    : 0
  const dispersion = inlierWeight
    ? inliers.reduce((sum, item) => sum + Math.abs(item.value - semitones) * item.weight, 0) / inlierWeight
    : 12
  const confidence = Math.max(0, Math.min(1,
    (inlierWeight / Math.max(0.01, totalWeight)) * (1 - Math.min(1, dispersion / 1.5)) * Math.min(1, differences.length / 5),
  ))
  return { semitones, confidence, inlierCount: inliers.length, totalCount: differences.length, weightedMeanCents }
}
