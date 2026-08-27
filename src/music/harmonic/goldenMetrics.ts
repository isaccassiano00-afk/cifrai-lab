import type { ChordEvent, HarmonicAnalysisResult, HarmonicGoldenMetrics, HarmonicGroundTruth } from '../../types/harmonicAnalysis'
import { parseDetectedChord } from './chordVocabulary'

function chordAt(events: Array<{ start: number; end: number; chord: string }>, timeMs: number): string {
  return events.find((event) => timeMs >= event.start && timeMs < event.end)?.chord ?? 'N'
}

function detectedChordAt(events: ChordEvent[], timeMs: number): string {
  return events.find((event) => timeMs >= event.startMs && timeMs < event.endMs)?.chord ?? 'N'
}

export function evaluateHarmonicGolden(result: HarmonicAnalysisResult, truth: HarmonicGroundTruth, stepMs = 20): HarmonicGoldenMetrics {
  const duration = Math.max(result.durationMs, truth.chords.at(-1)?.end ?? 0)
  let count = 0, chordCorrect = 0, rootCorrect = 0, qualityCorrect = 0
  for (let time = 0; time < duration; time += stepMs) {
    const expected = chordAt(truth.chords, time)
    const actual = detectedChordAt(result.chordEvents, time)
    const expectedParsed = parseDetectedChord(expected)
    const actualParsed = parseDetectedChord(actual)
    count += 1
    if (expected === actual) chordCorrect += 1
    if (expectedParsed.rootPitchClass === actualParsed.rootPitchClass) rootCorrect += 1
    if (expectedParsed.quality === actualParsed.quality) qualityCorrect += 1
  }
  const referenceBoundaries = truth.chords.slice(1).map((event) => event.start)
  const detectedBoundaries = result.chordEvents.slice(1).map((event) => event.startMs)
  const errors = referenceBoundaries.map((boundary) => detectedBoundaries.length ? Math.min(...detectedBoundaries.map((detected) => Math.abs(detected - boundary))) : duration)
  const falseChanges = detectedBoundaries.filter((boundary) => !referenceBoundaries.some((reference) => Math.abs(boundary - reference) <= 250)).length
  const keyLabel = `${truth.key} ${truth.mode === 'minor' ? 'menor' : 'maior'}`
  return {
    keyAccuracy: result.key.primary?.label === keyLabel ? 1 : 0,
    chordAccuracy: chordCorrect / Math.max(1, count),
    rootAccuracy: rootCorrect / Math.max(1, count),
    qualityAccuracy: qualityCorrect / Math.max(1, count),
    weightedChordSymbolRecall: chordCorrect / Math.max(1, count),
    meanBoundaryErrorMs: errors.reduce((sum, value) => sum + value, 0) / Math.max(1, errors.length),
    falseChangesPerMinute: falseChanges / Math.max(1 / 60, duration / 60_000),
    referenceDurationMs: duration,
  }
}
