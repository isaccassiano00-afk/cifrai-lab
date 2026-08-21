import { describe, expect, it } from 'vitest'
import baseline from '../../benchmarks/audio-baseline.json'
import { analyzeSamples, createSyntheticMelody } from './offlineAnalyzer'

describe('baseline do motor musical', () => {
  it('preserva resultado funcional e publica metricas comparaveis', async () => {
    const result = await analyzeSamples(createSyntheticMelody(undefined, baseline.sampleRate), baseline.sampleRate)
    const observed = {
      fixture: baseline.fixture,
      framesProcessed: result.metrics.framesProcessed,
      detectedNotes: result.notes.length,
      openingNotes: result.notes.slice(0, baseline.openingNotes.length).map((note) => note.note),
      primaryKey: result.keyEstimate.primary?.label ?? null,
      averagePitchIntervalMs: result.metrics.averagePitchIntervalMs,
      averageProcessingMs: result.metrics.averageProcessingMs,
      maxProcessingMs: result.metrics.maxProcessingMs,
      referenceAverageProcessingMs: baseline.referenceMachine.averageProcessingMs,
      referenceMaxProcessingMs: baseline.referenceMachine.maxProcessingMs,
    }

    console.info(`[audio-baseline] ${JSON.stringify(observed)}`)

    expect(observed.framesProcessed).toBe(baseline.framesProcessed)
    expect(observed.detectedNotes).toBeGreaterThanOrEqual(baseline.minimumDetectedNotes)
    expect(observed.openingNotes).toEqual(baseline.openingNotes)
    expect(observed.primaryKey).toBe(baseline.expectedPrimaryKey)
    expect(observed.averagePitchIntervalMs).toBeCloseTo(baseline.averagePitchIntervalMs, 6)
  })
})
