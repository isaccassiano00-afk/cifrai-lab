import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { loadPrivateFixture } from './privateGoldenFixtures'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { evaluateHarmonicGolden } from './goldenMetrics'
import { HARMONIC_SAMPLE_RATE } from './harmonicSampleRate'

function resampleLinear(input: Float32Array, fromRate: number, toRate: number) {
  const ratio = fromRate / toRate
  return Float32Array.from({ length: Math.round(input.length / ratio) }, (_, index) => {
    const position = index * ratio, lower = Math.floor(position), fraction = position - lower
    return input[lower]! * (1 - fraction) + (input[lower + 1] ?? input[lower]!) * fraction
  })
}

function resampleSinc(input: Float32Array, fromRate: number, toRate: number) {
  const ratio = fromRate / toRate, half = 24, phaseCount = 2048, cutoff = Math.min(1, toRate / fromRate) * .95
  const phases = Array.from({ length: phaseCount }, (_, phase) => {
    const weights = Array.from({ length: half * 2 }, (_, tap) => {
      const distance = phase / phaseCount - (tap - half + 1)
      const value = Math.PI * distance * cutoff
      return Math.abs(distance) < half ? cutoff * (Math.abs(value) < 1e-12 ? 1 : Math.sin(value) / value) * (.5 + .5 * Math.cos(Math.PI * distance / half)) : 0
    })
    const total = weights.reduce((sum, value) => sum + value, 0)
    return weights.map((value) => value / total)
  })
  return Float32Array.from({ length: Math.round(input.length / ratio) }, (_, index) => {
    const position = index * ratio, center = Math.floor(position)
    const weights = phases[Math.min(phaseCount - 1, Math.floor((position - center) * phaseCount))]!
    let result = 0
    for (let tap = 0; tap < weights.length; tap += 1) result += (input[center + tap - half + 1] ?? 0) * weights[tap]!
    return result
  })
}

// Independent input-rate generation is deliberately confined to this opt-in
// regression fixture. It is not a second production resampler or a music gate.
describe.skipIf(process.env.PRIVATE_AUDIO_GOLDEN !== '1')('regressão privada de invariância à taxa de entrada', () => {
  it('preserva eventos e métricas do PCM nativo após entradas 48k linear/sinc', async () => {
    const { audio, fixture, audioSha256, referenceSha256 } = loadPrivateFixture(resolve('test-audio-private'), 'guitarset-02_Rock3-148-C_comp.golden.json')
    const at48 = resampleSinc(audio.samples, audio.sampleRate, 48000)
    const engine = new DeterministicChordRecognitionEngine()
    const native = await engine.analyze(audio.samples, audio.sampleRate, 'original')
    const nativeMetrics = evaluateHarmonicGolden(native, fixture)
    const events = (result: typeof native) => result.chordEvents.map(({ startMs, endMs, chord }) => ({ startMs, endMs, chord }))
    const cases = [
      { label: 'linear-48k', samples: resampleLinear(audio.samples, audio.sampleRate, 48000), sampleRate: 48000 },
      { label: 'sinc-48k', samples: at48, sampleRate: 48000 },
      { label: 'sinc-roundtrip-44.1k', samples: resampleSinc(at48, 48000, 44100), sampleRate: 44100 },
    ]
    console.info('[CrossRateDiagnostic] Native reference', JSON.stringify({ audioSha256, referenceSha256, metrics: nativeMetrics, frames: native.frames.length }))
    for (const item of cases) {
      const result = await engine.analyze(item.samples, item.sampleRate, item.label)
      const metrics = evaluateHarmonicGolden(result, fixture)
      expect(result.sampleRate).toBe(HARMONIC_SAMPLE_RATE)
      expect(result.frames.length).toBe(native.frames.length)
      expect(Math.abs(result.durationMs - native.durationMs)).toBeLessThanOrEqual(1000 / HARMONIC_SAMPLE_RATE)
      expect(events(result), item.label).toEqual(events(native))
      expect(metrics, item.label).toEqual(nativeMetrics)
      expect(result.key.primary?.label).toBe(native.key.primary?.label)
      console.info('[CrossRateDiagnostic]', JSON.stringify({ label: item.label, sourceSampleRate: item.sampleRate, analysisSampleRate: result.sampleRate,
        key: result.key, metrics, frames: result.frames.length,
        events: result.chordEvents.map((event) => `${Math.round(event.startMs)}:${event.chord}`) }))
    }
  }, 120_000)
})
