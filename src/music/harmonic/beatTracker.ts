import type { BeatEstimate, HarmonicFrame } from '../../types/harmonicAnalysis'

interface Onset { timeMs: number; strength: number }
const emptyBeat = (): BeatEstimate => ({ bpm: null, confidence: 0, timeSignature: 'unknown', beatTimesMs: [] })
const median = (values: number[]) => {
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length ? (sorted[middle]! + sorted[Math.max(0, middle - (sorted.length % 2 === 0 ? 1 : 0))]!) / 2 : 0
}

function findOnsets(frames: HarmonicFrame[], hopDurationMs: number): Onset[] {
  const flux = frames.map((frame) => Number.isFinite(frame.spectralFlux) && frame.rms >= .004 ? Math.max(0, frame.spectralFlux) : 0)
  const middle = median(flux)
  const deviation = median(flux.map((value) => Math.abs(value - middle)))
  const maximum = flux.reduce((largest, value) => Math.max(largest, value), 0)
  const threshold = Math.max(.008, middle + deviation * 1.5, maximum * .08)
  const onsets: Onset[] = []
  for (let index = 1; index < flux.length - 1; index += 1) {
    const value = flux[index]!
    if (value <= threshold || value <= flux[index - 1]! || value < flux[index + 1]!) continue
    const onset = { timeMs: frames[index]!.timestampMs, strength: value / Math.max(1e-9, maximum) }
    const previous = onsets.at(-1)
    if (previous && onset.timeMs - previous.timeMs < Math.max(150, hopDurationMs * 2)) {
      if (onset.strength > previous.strength) onsets[onsets.length - 1] = onset
    } else onsets.push(onset)
  }
  return onsets
}

export function estimateBeat(frames: HarmonicFrame[], hopDurationMs: number): BeatEstimate {
  if (frames.length < 24 || !Number.isFinite(hopDurationMs) || hopDurationMs <= 0) return emptyBeat()
  const onsets = findOnsets(frames, hopDurationMs)
  if (onsets.length < 4) return emptyBeat()

  let bestScore = 0
  let bestPath: number[] = []
  let bestPeriod = 0
  // Every beat needs an observed spectral-flux peak. This path allows timing
  // drift and one missing pulse without filling gaps with generated ticks.
  for (let bpm = 55; bpm <= 180; bpm += 1) {
    const period = 60_000 / bpm
    const scores = onsets.map((onset) => .5 + onset.strength)
    const previous = onsets.map(() => -1)
    for (let index = 0; index < onsets.length; index += 1) {
      for (let prior = index - 1; prior >= 0; prior -= 1) {
        const elapsed = onsets[index]!.timeMs - onsets[prior]!.timeMs
        if (elapsed > period * 2.22) break
        const steps = Math.round(elapsed / period)
        if (steps < 1 || steps > 2) continue
        const error = Math.abs(elapsed / (steps * period) - 1)
        if (error > .22) continue
        const score = scores[prior]! + .5 + onsets[index]!.strength - error * 4 - (steps - 1) * .4
        if (score > scores[index]!) { scores[index] = score; previous[index] = prior }
      }
    }
    const last = scores.reduce((best, value, index) => value > scores[best]! ? index : best, 0)
    if (scores[last]! <= bestScore) continue
    bestScore = scores[last]!
    bestPeriod = period
    const path: number[] = []
    for (let index = last; index >= 0; index = previous[index]!) path.push(index)
    bestPath = path.reverse()
  }
  if (bestPath.length < 4) return emptyBeat()
  const beatTimesMs = bestPath.map((index) => onsets[index]!.timeMs)
  const intervals = beatTimesMs.slice(1).map((time, index) => {
    const elapsed = time - beatTimesMs[index]!
    return elapsed / Math.max(1, Math.round(elapsed / bestPeriod))
  })
  const period = median(intervals)
  const timingError = median(intervals.map((interval) => Math.abs(interval / period - 1)))
  const coverage = bestPath.length / onsets.length
  const support = Math.min(1, (bestPath.length - 1) / 6)
  const confidence = Math.max(0, 1 - timingError / .22) * (.5 + coverage * .5) * support
  if (!period || confidence < .35) return emptyBeat()
  return { bpm: Math.round(60_000 / period * 10) / 10, confidence, timeSignature: 'unknown', beatTimesMs }
}
