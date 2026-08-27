import type { BeatEstimate, HarmonicFrame } from '../../types/harmonicAnalysis'

export function estimateBeat(frames: HarmonicFrame[], hopDurationMs: number): BeatEstimate {
  if (frames.length < 24) return { bpm: null, confidence: 0, timeSignature: 'unknown', beatTimesMs: [] }
  const flux = frames.map((frame) => frame.spectralFlux)
  const mean = flux.reduce((sum, value) => sum + value, 0) / flux.length
  const centered = flux.map((value) => Math.max(0, value - mean * 0.82))
  let bestBpm = 0
  let bestScore = 0
  let totalScore = 0
  for (let bpm = 55; bpm <= 180; bpm += 1) {
    const lag = Math.max(1, Math.round(60_000 / (bpm * hopDurationMs)))
    let score = 0
    for (let index = lag; index < centered.length; index += 1) score += (centered[index] ?? 0) * (centered[index - lag] ?? 0)
    const preference = bpm >= 70 && bpm <= 145 ? 1 : 0.88
    score *= preference
    totalScore += score
    if (score > bestScore) { bestScore = score; bestBpm = bpm }
  }
  if (!bestBpm || bestScore <= 1e-8) return { bpm: null, confidence: 0, timeSignature: 'unknown', beatTimesMs: [] }
  const confidence = Math.min(1, bestScore / Math.max(1e-9, totalScore / 126) / 5)
  const beatDuration = 60_000 / bestBpm
  const strongest = centered.reduce((best, value, index) => value > (centered[best] ?? 0) ? index : best, 0)
  const anchor = strongest * hopDurationMs
  const beatTimesMs: number[] = []
  for (let time = anchor % beatDuration; time <= frames.at(-1)!.timestampMs + hopDurationMs; time += beatDuration) beatTimesMs.push(time)
  return { bpm: bestBpm, confidence, timeSignature: confidence >= 0.42 ? '4/4' : 'unknown', beatTimesMs }
}
