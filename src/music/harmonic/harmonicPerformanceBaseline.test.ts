import { expect, it } from 'vitest'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { createSyntheticChordProgression } from './testSignal'

it('mede um workload sintético fixo de 30s sem representar acurácia em gravações', async () => {
  const sampleRate = 44_100
  const symbols = ['C', 'F', 'G', 'C', 'Am', 'Dm', 'E7', 'Am', 'Fmaj7', 'G7', 'C', 'Gsus4', 'G', 'Caug', 'C']
  const samples = createSyntheticChordProgression(symbols.map((chord) => ({ chord, durationSeconds: 2 })), sampleRate)
  const result = await new DeterministicChordRecognitionEngine().analyze(samples, sampleRate, 'synthetic-30s-performance-v1')
  console.info('[HarmonicPerformance]', JSON.stringify({
    fixture: 'synthetic-30s-performance-v1', fixtureKind: 'synthetic', sampleRate,
    engine: result.engine, eventCount: result.chordEvents.length,
    ...result.metrics,
    memoryMeasurement: 'estimated JS working set; not measured heap/RSS',
  }))
  expect(result.durationMs).toBe(30_000)
  expect(result.metrics.framesProcessed).toBe(Math.ceil(samples.length / 2048))
  expect(result.metrics.averageFrameProcessingMs).toBeGreaterThan(0)
  expect(result.metrics.realTimeFactor).toBeLessThan(1)
}, 30_000)
