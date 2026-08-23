import type {
  MelodyFeatureEvent,
  MelodyMatchEvaluation,
  MelodyMatcher,
  MelodyMatchResult,
  MelodyReference,
  MelodySequence,
} from '../types/melodyMatching'

export interface SubsequenceDtwOptions {
  minimumQueryEvents?: number
  insertionPenalty?: number
  deletionPenalty?: number
}

interface Cell {
  cost: number
  previous: 'diagonal' | 'query-gap' | 'reference-gap' | null
}

interface Alignment {
  cost: number
  startTransitionIndex: number
  endTransitionIndex: number
  diagonalPairs: Array<[number, number]>
  steps: number
}

const DEFAULT_MINIMUM_QUERY_EVENTS = 5

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2) return sorted[middle] ?? 0
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

function weightedMedian(values: Array<{ value: number; weight: number }>): number {
  if (!values.length) return 0
  const sorted = [...values].sort((left, right) => left.value - right.value)
  const total = sorted.reduce((sum, item) => sum + item.weight, 0)
  let cumulative = 0
  for (const item of sorted) {
    cumulative += item.weight
    if (cumulative >= total / 2) return item.value
  }
  return sorted.at(-1)?.value ?? 0
}

function transitionCost(query: MelodyFeatureEvent, reference: MelodyFeatureEvent): number {
  const intervalDifference = Math.abs((query.interval ?? 0) - (reference.interval ?? 0))
  const intervalCost = intervalDifference === 0 ? 0 : intervalDifference === 1 ? 0.18 : clamp(intervalDifference / 7)
  const contourCost = query.contour === reference.contour
    ? 0
    : query.contour === 'same' || reference.contour === 'same' ? 0.45 : 0.8
  const durationRatio = query.relativeDuration / Math.max(0.01, reference.relativeDuration)
  const durationCost = clamp(Math.abs(Math.log2(durationRatio)) / 2)
  const reliability = Math.min(query.confidence, reference.confidence, query.stability, reference.stability)
  const weightedCost = intervalCost * 0.72 + contourCost * 0.18 + durationCost * 0.1
  return weightedCost * (0.72 + reliability * 0.28)
}

function alignSubsequence(
  queryTransitions: MelodyFeatureEvent[],
  referenceTransitions: MelodyFeatureEvent[],
  insertionPenalty: number,
  deletionPenalty: number,
): Alignment {
  const rows = queryTransitions.length + 1
  const columns = referenceTransitions.length + 1
  const matrix: Cell[][] = Array.from({ length: rows }, () => (
    Array.from({ length: columns }, () => ({ cost: Number.POSITIVE_INFINITY, previous: null }))
  ))
  for (let column = 0; column < columns; column += 1) {
    const cell = matrix[0]?.[column]
    if (cell) cell.cost = 0
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const query = queryTransitions[row - 1]
      const reference = referenceTransitions[column - 1]
      if (!query || !reference) continue
      const diagonal = (matrix[row - 1]?.[column - 1]?.cost ?? Number.POSITIVE_INFINITY) + transitionCost(query, reference)
      const queryGap = (matrix[row - 1]?.[column]?.cost ?? Number.POSITIVE_INFINITY) + insertionPenalty
      const referenceGap = (matrix[row]?.[column - 1]?.cost ?? Number.POSITIVE_INFINITY) + deletionPenalty
      const cell = matrix[row]?.[column]
      if (!cell) continue
      if (diagonal <= queryGap && diagonal <= referenceGap) {
        cell.cost = diagonal
        cell.previous = 'diagonal'
      } else if (queryGap <= referenceGap) {
        cell.cost = queryGap
        cell.previous = 'query-gap'
      } else {
        cell.cost = referenceGap
        cell.previous = 'reference-gap'
      }
    }
  }

  let endColumn = 1
  let bestCost = Number.POSITIVE_INFINITY
  for (let column = 1; column < columns; column += 1) {
    const cost = matrix[rows - 1]?.[column]?.cost ?? Number.POSITIVE_INFINITY
    if (cost < bestCost) {
      bestCost = cost
      endColumn = column
    }
  }

  let row = rows - 1
  let column = endColumn
  let steps = 0
  const diagonalPairs: Array<[number, number]> = []
  while (row > 0 && column > 0) {
    const previous = matrix[row]?.[column]?.previous
    if (previous === 'diagonal') {
      diagonalPairs.push([row - 1, column - 1])
      row -= 1
      column -= 1
    } else if (previous === 'query-gap') {
      row -= 1
    } else if (previous === 'reference-gap') {
      column -= 1
    } else {
      break
    }
    steps += 1
  }

  return {
    cost: bestCost,
    startTransitionIndex: column,
    endTransitionIndex: Math.max(column, endColumn - 1),
    diagonalPairs: diagonalPairs.reverse(),
    steps,
  }
}

function matchOne(
  query: MelodySequence,
  reference: MelodyReference,
  insertionPenalty: number,
  deletionPenalty: number,
): MelodyMatchResult {
  const queryTransitions = query.events.slice(1)
  const referenceTransitions = reference.sequence.events.slice(1)
  const alignment = alignSubsequence(queryTransitions, referenceTransitions, insertionPenalty, deletionPenalty)
  const normalizationLength = Math.max(queryTransitions.length, alignment.steps, 1)
  const normalizedCost = clamp(alignment.cost / normalizationLength)
  const transpositions = alignment.diagonalPairs.map(([queryTransition, referenceTransition]) => {
    const queryEvent = query.events[queryTransition + 1]
    const referenceEvent = reference.sequence.events[referenceTransition + 1]
    return queryEvent && referenceEvent ? queryEvent.midi - referenceEvent.midi : 0
  })
  const rawMedian = median(transpositions)
  const weightedTranspositions = alignment.diagonalPairs.map(([queryTransition, referenceTransition]) => {
    const queryEvent = query.events[queryTransition + 1]
    const referenceEvent = reference.sequence.events[referenceTransition + 1]
    return {
      value: queryEvent && referenceEvent ? queryEvent.midi - referenceEvent.midi : 0,
      weight: Math.max(0.05, Math.min(queryEvent?.confidence ?? 0, referenceEvent?.confidence ?? 0)),
    }
  })
  const inliers = weightedTranspositions.filter((item) => Math.abs(item.value - rawMedian) <= 1.5)
  const estimatedTransposition = Math.round(weightedMedian(inliers.length ? inliers : weightedTranspositions))
  const totalWeight = weightedTranspositions.reduce((sum, item) => sum + item.weight, 0)
  const inlierWeight = inliers.reduce((sum, item) => sum + item.weight, 0)
  const dispersion = inliers.length
    ? inliers.reduce((sum, item) => sum + Math.abs(item.value - estimatedTransposition) * item.weight, 0) / Math.max(0.01, inlierWeight)
    : 12
  const transpositionConfidence = clamp((inlierWeight / Math.max(0.01, totalWeight)) * (1 - clamp(dispersion / 2)))
  const alignmentPairs = alignment.diagonalPairs.map(([queryTransition, referenceTransition]) => ({
    queryIndex: queryTransition + 1,
    referenceIndex: referenceTransition + 1,
    cost: transitionCost(query.events[queryTransition + 1]!, reference.sequence.events[referenceTransition + 1]!),
  }))
  const matchedStartIndex = alignment.startTransitionIndex
  const matchedEndIndex = Math.min(reference.sequence.events.length - 1, alignment.endTransitionIndex + 1)
  const lengthEvidence = clamp((query.events.length - 3) / 5)
  const evidenceFactor = 0.96 + lengthEvidence * 0.04
  const similarity = clamp((1 - normalizedCost * 2) * evidenceFactor)
  return {
    referenceId: reference.id,
    referenceName: reference.name,
    ...(reference.artist ? { artist: reference.artist } : {}),
    similarity,
    matchedStartIndex,
    matchedEndIndex,
    estimatedTransposition,
    transpositionConfidence,
    normalizedCost,
    alignmentPairs,
    alignedEventCount: alignment.diagonalPairs.length + 1,
    queryEventCount: query.events.length,
    referenceEventCount: reference.sequence.events.length,
  }
}

export class SubsequenceDtwMelodyMatcher implements MelodyMatcher {
  readonly minimumQueryEvents: number
  private readonly insertionPenalty: number
  private readonly deletionPenalty: number

  constructor(options: SubsequenceDtwOptions = {}) {
    this.minimumQueryEvents = options.minimumQueryEvents ?? DEFAULT_MINIMUM_QUERY_EVENTS
    this.insertionPenalty = options.insertionPenalty ?? 0.42
    this.deletionPenalty = options.deletionPenalty ?? 0.38
  }

  match(query: MelodySequence, candidates: MelodyReference[]): MelodyMatchResult[] {
    if (query.events.length < this.minimumQueryEvents) return []
    return candidates
      .filter((candidate) => candidate.sequence.events.length >= this.minimumQueryEvents)
      .map((candidate) => matchOne(query, candidate, this.insertionPenalty, this.deletionPenalty))
      .sort((left, right) => right.similarity - left.similarity)
  }

  evaluate(query: MelodySequence, candidates: MelodyReference[]): MelodyMatchEvaluation {
    const startedAt = performance.now()
    const results = this.match(query, candidates)
    const processingTimeMs = performance.now() - startedAt
    const best = results[0] ?? null
    const second = results[1] ?? null
    const margin = best ? best.similarity - (second?.similarity ?? 0) : 0
    let status: MelodyMatchEvaluation['status'] = 'insufficient'
    if (query.events.length >= this.minimumQueryEvents) {
      if (!best || best.similarity < 0.55) status = 'no-match'
      else if (margin < 0.08) status = 'ambiguous'
      else if (best.similarity >= 0.82 && margin >= 0.12) status = 'high'
      else if (best.similarity >= 0.65) status = 'medium'
      else status = 'ambiguous'
    }
    return { status, results, best, second, margin, minimumEvents: this.minimumQueryEvents, processingTimeMs }
  }
}
