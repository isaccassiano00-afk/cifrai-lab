import { describe, expect, it } from 'vitest'
import { midiToFrequency, midiToNoteParts } from '../music/noteUtils'
import type { MelodyReference, MelodySequence } from '../types/melodyMatching'
import type { MelodyNote } from '../types/music'
import { createMelodyReference, normalizeMelodyEvents } from './melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from './subsequenceDtwMatcher'

const TARGET_ID = 'controlled-target'
const TARGET = [55, 57, 59, 60, 62, 64, 67, 64, 62, 60, 57, 55]
const TARGET_FRAGMENT = [60, 62, 64, 67, 64, 62]

function notes(midis: number[], scale = 1): MelodyNote[] {
  let timestamp = 0
  return midis.map((midi, index) => {
    const durationMs = (index % 4 === 2 ? 720 : 420) * scale
    const parts = midiToNoteParts(midi)
    const note: MelodyNote = {
      timestamp,
      midi,
      note: parts.note,
      noteName: parts.noteName,
      octave: parts.octave,
      averageFrequency: midiToFrequency(midi),
      averageCents: index % 2 ? 6 : -5,
      durationMs,
      confidence: 0.93,
    }
    timestamp += durationMs
    return note
  })
}

function syntheticMelody(index: number, length = 12): number[] {
  const melody = [48 + (index % 18)]
  for (let step = 1; step < length; step += 1) {
    let interval = (((index + 3) * (step + 5) * 7) % 13) - 6
    if (interval === 0) interval = index % 2 ? 4 : -4
    melody.push((melody.at(-1) ?? 60) + interval)
  }
  return melody
}

function library(size: number): MelodyReference[] {
  const references = [createMelodyReference('Alvo controlado', notes(TARGET), { id: TARGET_ID })]
  for (let index = 1; index < size; index += 1) {
    references.push(createMelodyReference(`Sintética ${index}`, notes(syntheticMelody(index)), { id: `synthetic-${index}` }))
  }
  return references
}

function queries(): MelodySequence[] {
  return [
    normalizeMelodyEvents(notes(TARGET_FRAGMENT)),
    normalizeMelodyEvents(notes(TARGET_FRAGMENT.map((midi) => midi + 7))),
    normalizeMelodyEvents(notes(TARGET_FRAGMENT, 1.8)),
    normalizeMelodyEvents(notes([60, 62, 65, 67, 64, 62])),
    normalizeMelodyEvents(notes([60, 62, 64, 64, 67, 64, 62])),
  ]
}

function runBenchmark(referenceCount: number) {
  const matcher = new SubsequenceDtwMelodyMatcher()
  const references = library(referenceCount)
  const controlledQueries = queries()
  const iterations = 20
  const beforeHeap = process.memoryUsage().heapUsed
  const startedAt = performance.now()
  let evaluations = controlledQueries.map((query) => matcher.evaluate(query, references))
  for (let iteration = 1; iteration < iterations; iteration += 1) {
    evaluations = controlledQueries.map((query) => matcher.evaluate(query, references))
  }
  const elapsedMs = performance.now() - startedAt
  const afterHeap = process.memoryUsage().heapUsed
  const targetRanks = evaluations.map((evaluation) => evaluation.results.findIndex((result) => result.referenceId === TARGET_ID) + 1)
  const top1Accuracy = targetRanks.filter((rank) => rank === 1).length / targetRanks.length
  const top3Accuracy = targetRanks.filter((rank) => rank > 0 && rank <= 3).length / targetRanks.length
  const first = evaluations[0]
  const differentQueries = [
    [60, 61, 66, 63, 70, 58],
    [54, 59, 55, 62, 57, 65],
    [72, 65, 71, 63, 69, 60],
    [48, 54, 49, 57, 51, 61],
    [67, 60, 66, 58, 65, 55],
  ].map((midi) => normalizeMelodyEvents(notes(midi)))
  const falsePositiveRate = differentQueries
    .map((query) => matcher.evaluate(query, references))
    .filter((evaluation) => (evaluation.best?.similarity ?? 0) >= 0.65)
    .length / differentQueries.length
  let firstIdentificationAtEvents: number | null = null
  for (let count = 3; count <= TARGET_FRAGMENT.length; count += 1) {
    const progressive = matcher.evaluate(normalizeMelodyEvents(notes(TARGET_FRAGMENT.slice(0, count))), references)
    if (progressive.best?.referenceId === TARGET_ID && (progressive.status === 'medium' || progressive.status === 'high')) {
      firstIdentificationAtEvents = count
      break
    }
  }
  return {
    referenceCount,
    averageMelodyLength: references.reduce((sum, reference) => sum + reference.sequence.events.length, 0) / references.length,
    queryCount: controlledQueries.length,
    iterations,
    averageMatchingMs: elapsedMs / (controlledQueries.length * iterations),
    heapDeltaBytes: Math.max(0, afterHeap - beforeHeap),
    serializedLibraryBytes: Buffer.byteLength(JSON.stringify(references)),
    top1Accuracy,
    top3Accuracy,
    correctScore: first?.best?.similarity ?? 0,
    correctPosition: first?.best ? [first.best.matchedStartIndex, first.best.matchedEndIndex] : null,
    marginToSecond: first?.margin ?? 0,
    firstIdentificationAtEvents,
    falsePositiveRate,
  }
}

describe('baseline de matching melódico', () => {
  it.each([10, 100])('mede biblioteca com %i referências', (referenceCount) => {
    const metrics = runBenchmark(referenceCount)
    console.info('[melody-matching-baseline]', JSON.stringify(metrics))
    expect(metrics.top1Accuracy).toBe(1)
    expect(metrics.top3Accuracy).toBe(1)
    expect(metrics.correctScore).toBeGreaterThan(0.9)
    expect(metrics.correctPosition).toEqual([3, 8])
    expect(metrics.marginToSecond).toBeGreaterThan(0.1)
    expect(metrics.firstIdentificationAtEvents).not.toBeNull()
    expect(metrics.falsePositiveRate).toBeLessThanOrEqual(0.2)
    expect(metrics.averageMatchingMs).toBeLessThan(50)
  })
})
