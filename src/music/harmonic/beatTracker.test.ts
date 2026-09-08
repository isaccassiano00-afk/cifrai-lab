import { describe, expect, it } from 'vitest'
import type { HarmonicFrame } from '../../types/harmonicAnalysis'
import { estimateBeat } from './beatTracker'

function onsetFrames(times: number[], durationMs = 6000, hop = 20): HarmonicFrame[] {
  return Array.from({ length: Math.ceil(durationMs / hop) }, (_, index) => ({
    timestampMs: index * hop, durationMs: hop, rms: .1,
    spectralFlux: times.includes(index * hop) ? 1 : 0,
    chroma: [], hpcp: [], bassChroma: [], spectrum: [], candidates: [], selectedChord: 'N', confidence: 0,
  }))
}

describe('pulsação observada no áudio', () => {
  it('recupera 120 BPM mantendo timestamps dos ataques e compasso desconhecido', () => {
    const times = Array.from({ length: 10 }, (_, index) => 320 + index * 500)
    const result = estimateBeat(onsetFrames(times), 20)
    expect(result.bpm).toBeCloseTo(120)
    expect(result.beatTimesMs).toEqual(times)
    expect(result.timeSignature).toBe('unknown')
  })

  it('acompanha variação temporal sem extrapolar beats em silêncio', () => {
    const times = [300, 800, 1320, 1800, 2300, 3320, 3840, 4320]
    const result = estimateBeat(onsetFrames(times, 8000), 20)
    expect(result.bpm).toBeGreaterThan(110)
    expect(result.bpm).toBeLessThan(130)
    expect(result.beatTimesMs).toEqual(times)
    expect(result.beatTimesMs).not.toContain(2800)
    expect(result.confidence).toBeLessThanOrEqual(1)
  })

  it('não deduz pulso de silêncio, fluxo constante ou ataques insuficientes', () => {
    expect(estimateBeat(onsetFrames([]), 20).bpm).toBeNull()
    expect(estimateBeat(onsetFrames([500, 1000, 1500]), 20).bpm).toBeNull()
    const constant = onsetFrames([]).map((frame) => ({ ...frame, spectralFlux: .2 }))
    expect(estimateBeat(constant, 20).beatTimesMs).toEqual([])
    expect(estimateBeat(constant, 0).bpm).toBeNull()
  })
})
