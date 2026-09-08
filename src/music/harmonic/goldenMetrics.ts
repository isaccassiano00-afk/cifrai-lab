import type { HarmonicAnalysisResult, HarmonicGoldenMetrics, HarmonicGroundTruth } from '../../types/harmonicAnalysis'
import { parseChord } from '../harmony/chordParser'
import { parseGoldenChord } from './goldenChordLabels'

export interface TimedChord { start: number; end: number; chord: string }

function signature(chord: string): string {
  const parsed = parseGoldenChord(chord)
  return `${parsed.rootPitchClass}:${parsed.quality}:${parsed.bassPitchClass ?? parsed.rootPitchClass}`
}

function validateIntervals(events: TimedChord[], label: string): void {
  let end = 0
  for (const event of events) {
    if (!Number.isFinite(event.start) || !Number.isFinite(event.end) || event.start < 0 || event.end <= event.start) throw new Error(`${label}: intervalo inválido.`)
    if (event.start < end - 1e-6) throw new Error(`${label}: intervalos sobrepostos ou fora de ordem.`)
    if (typeof event.chord !== 'string') throw new Error(`${label}: acorde deve ser texto.`)
    parseGoldenChord(event.chord)
    end = event.end
  }
}

/** Missing timeUnit retains the original millisecond fixtures; new fixtures must state it. */
export function normalizeGroundTruth(truth: HarmonicGroundTruth): TimedChord[] {
  if (truth.timeUnit !== undefined && truth.timeUnit !== 'seconds' && truth.timeUnit !== 'milliseconds') throw new Error('timeUnit deve ser seconds ou milliseconds.')
  if (!Array.isArray(truth.chords) || !truth.chords.length) throw new Error('A referência precisa conter acordes anotados.')
  if (truth.mode !== undefined && truth.mode !== 'major' && truth.mode !== 'minor') throw new Error('Modo tonal inválido.')
  if (typeof truth.key !== 'string' || !/^[A-G](?:#|b)?$/.test(truth.key)) throw new Error('Tônica de referência inválida.')
  const scale = truth.timeUnit === 'seconds' ? 1000 : 1
  const events = truth.chords.map((event) => {
    if (!event || typeof event.start !== 'number' || typeof event.end !== 'number') throw new Error('Referência: tempos devem ser números.')
    return { ...event, start: event.start * scale, end: event.end * scale }
  })
  validateIntervals(events, 'Referência')
  return events
}

function changeBoundaries(events: TimedChord[]): number[] {
  return events.slice(1).flatMap((event, index) => {
    const previous = events[index]!
    // A gap is unannotated time, not evidence of a chord change.
    return Math.abs(previous.end - event.start) < 1e-6 && signature(previous.chord) !== signature(event.chord) ? [event.start] : []
  })
}

/** Monotonic, one-to-one assignment: maximize matches, then minimize absolute error. */
function matchBoundaries(reference: number[], detected: number[], toleranceMs: number): { matched: number; totalError: number } {
  type Match = { matched: number; totalError: number }
  const better = (left: Match, right: Match): Match => left.matched > right.matched || (left.matched === right.matched && left.totalError <= right.totalError) ? left : right
  let previous: Match[] = Array.from({ length: detected.length + 1 }, () => ({ matched: 0, totalError: 0 }))
  for (const boundary of reference) {
    const current: Match[] = [{ matched: 0, totalError: 0 }]
    for (let column = 1; column <= detected.length; column += 1) {
      let best = better(previous[column]!, current[column - 1]!)
      const error = Math.abs(boundary - detected[column - 1]!)
      if (error <= toleranceMs) best = better(best, { matched: previous[column - 1]!.matched + 1, totalError: previous[column - 1]!.totalError + error })
      current.push(best)
    }
    previous = current
  }
  return previous[detected.length]!
}

export function evaluateHarmonicGolden(result: HarmonicAnalysisResult, truth: HarmonicGroundTruth): HarmonicGoldenMetrics {
  const reference = normalizeGroundTruth(truth)
  const detected = result.chordEvents.map((event) => ({ start: event.startMs, end: event.endMs, chord: event.chord }))
  validateIntervals(detected, 'Resultado')
  let annotatedDurationMs = 0, harmonicDurationMs = 0, chordCorrectMs = 0, rootCorrectMs = 0, qualityCorrectMs = 0
  let cursor = 0
  for (const expected of reference) {
    const expectedParsed = parseGoldenChord(expected.chord)
    const duration = expected.end - expected.start
    annotatedDurationMs += duration
    if (expected.chord !== 'N') harmonicDurationMs += duration
    while (cursor < detected.length && detected[cursor]!.end <= expected.start) cursor += 1
    let time = expected.start
    let index = cursor
    while (time < expected.end) {
      const candidate = detected[index]
      const coversTime = candidate && candidate.start <= time && candidate.end > time
      const actual = coversTime ? candidate.chord : 'N'
      const end = Math.min(expected.end, coversTime ? candidate.end : candidate && candidate.start > time ? candidate.start : expected.end)
      const overlap = end - time
      const actualParsed = parseGoldenChord(actual)
      if (signature(expected.chord) === signature(actual)) chordCorrectMs += overlap
      if (expected.chord !== 'N') {
        if (expectedParsed.rootPitchClass === actualParsed.rootPitchClass) rootCorrectMs += overlap
        if (expectedParsed.quality === actualParsed.quality) qualityCorrectMs += overlap
      }
      time = end
      if (candidate && time >= candidate.end) index += 1
    }
  }
  const referenceBoundaries = changeBoundaries(reference)
  const detectedBoundaries = changeBoundaries(detected).filter((boundary) => reference.some((event) => boundary > event.start && boundary < event.end) || referenceBoundaries.includes(boundary))
  const match = matchBoundaries(referenceBoundaries, detectedBoundaries, 250)
  const extraBoundaryCount = detectedBoundaries.length - match.matched
  const primary = result.key.primary
  return {
    keyAccuracy: primary && primary.tonicPitchClass === parseChord(truth.key).rootPitchClass && primary.mode === (truth.mode ?? 'major') ? 1 : 0,
    chordAccuracy: chordCorrectMs / annotatedDurationMs,
    rootAccuracy: harmonicDurationMs ? rootCorrectMs / harmonicDurationMs : null,
    qualityAccuracy: harmonicDurationMs ? qualityCorrectMs / harmonicDurationMs : null,
    weightedChordSymbolRecall: chordCorrectMs / annotatedDurationMs,
    meanBoundaryErrorMs: match.matched ? match.totalError / match.matched : null,
    falseChangesPerMinute: extraBoundaryCount / (annotatedDurationMs / 60_000),
    referenceDurationMs: reference.at(-1)!.end,
    annotatedDurationMs,
    evaluatedHarmonicDurationMs: harmonicDurationMs,
    matchedBoundaryCount: match.matched,
    missedBoundaryCount: referenceBoundaries.length - match.matched,
    extraBoundaryCount,
  }
}
