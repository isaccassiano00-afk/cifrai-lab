import { describe, expect, it } from 'vitest'
import { HARMONIC_SAMPLE_RATE, normalizeHarmonicPcm } from './harmonicSampleRate'

function tone(rate: number, frequency: number, seconds = .25) {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, index) => .5 * Math.sin(2 * Math.PI * frequency * index / rate))
}
function rms(samples: Float32Array) {
  // Exclude filter start/end transients, not signal content.
  const center = samples.subarray(100, samples.length - 100)
  return Math.sqrt(center.reduce((sum, sample) => sum + sample * sample, 0) / center.length)
}

describe('grade de amostragem harmônica canônica', () => {
  it('preserva a referência PCM de 44,1 kHz sem copiar nem alterar amostras', async () => {
    const samples = tone(HARMONIC_SAMPLE_RATE, 440)
    const original = samples.slice()
    expect(await normalizeHarmonicPcm(samples, HARMONIC_SAMPLE_RATE)).toBe(samples)
    expect(samples).toEqual(original)
  })

  it.each([8000, 22050, 48000, 96000, 192000])('preserva frequência, amplitude, duração e entrada a %i Hz', async (sourceRate) => {
    const samples = tone(sourceRate, 440)
    const original = samples.slice()
    const output = await normalizeHarmonicPcm(samples, sourceRate)
    const expected = tone(HARMONIC_SAMPLE_RATE, 440)
    expect(output.length).toBe(Math.round(samples.length * HARMONIC_SAMPLE_RATE / sourceRate))
    const error = Float32Array.from(output, (sample, index) => sample - expected[index]!)
    expect(rms(error)).toBeLessThan(.001)
    expect(rms(output)).toBeCloseTo(Math.sqrt(.125), 2)
    expect(samples).toEqual(original)
  })

  it.each([48000, 96000, 192000])('suprime energia acima de Nyquist no downsampling de %i Hz', async (sourceRate) => {
    const aliased = await normalizeHarmonicPcm(tone(sourceRate, sourceRate === 48000 ? 23500 : 30000), sourceRate)
    expect(rms(aliased)).toBeLessThan(.04)
  })

  it('mantém progresso monotônico e duração arredondada em entradas não alinhadas', async () => {
    const progress: number[] = []
    const source = new Float32Array(48123)
    const output = await normalizeHarmonicPcm(source, 48000, undefined, (value) => progress.push(value))
    expect(Math.abs(output.length / HARMONIC_SAMPLE_RATE - source.length / 48000)).toBeLessThanOrEqual(.5 / HARMONIC_SAMPLE_RATE)
    expect(progress.length).toBeGreaterThan(1)
    expect(progress.every((value, index) => value > 0 && value <= 1 && (index === 0 || value > progress[index - 1]!))).toBe(true)
    expect(progress.at(-1)).toBe(1)
    expect(await normalizeHarmonicPcm(new Float32Array([.5]), 192000)).toHaveLength(1)
  })

  it('recusa PCM malformado inclusive no caminho sem conversão', async () => {
    for (const rate of [0, 7999, 192001, 44100.5, NaN, Infinity]) await expect(normalizeHarmonicPcm(new Float32Array(8), rate)).rejects.toThrow('sample rate inválido')
    await expect(normalizeHarmonicPcm(new Float32Array(), 44100)).rejects.toThrow('Áudio vazio')
    await expect(normalizeHarmonicPcm(new Float32Array(8000 * 300 + 1), 8000)).rejects.toThrow('5 minutos')
    for (const rate of [44100, 48000]) {
      for (const invalid of [NaN, Infinity, -Infinity]) await expect(normalizeHarmonicPcm(new Float32Array([0, invalid]), rate)).rejects.toThrow('amostras inválidas')
    }
  })

  it('cancela antes da alocação e durante conversão sem mutar o PCM original', async () => {
    const samples = tone(48000, 440, .5)
    const original = samples.slice()
    const preAborted = new AbortController(); preAborted.abort()
    await expect(normalizeHarmonicPcm(samples, 48000, preAborted.signal)).rejects.toMatchObject({ name: 'AbortError' })
    const controller = new AbortController()
    const progress: number[] = []
    await expect(normalizeHarmonicPcm(samples, 48000, controller.signal, (value) => {
      progress.push(value); controller.abort()
    })).rejects.toMatchObject({ name: 'AbortError' })
    expect(progress).toHaveLength(1)
    expect(progress[0]).toBeLessThan(1)
    expect(samples).toEqual(original)
  })
})
