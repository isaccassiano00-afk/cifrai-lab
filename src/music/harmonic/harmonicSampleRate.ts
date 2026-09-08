/** Fixed FFT/chroma grid shared by harmonic files, microphone capture and CLI goldens. */
export const HARMONIC_SAMPLE_RATE = 44_100

const PHASE_COUNT = 2048
const HALF_TAPS = 24
const OUTPUT_CHUNK = 8192
export const HARMONIC_RESAMPLER_WORKSPACE_BYTES = PHASE_COUNT * HALF_TAPS * 2 * Float64Array.BYTES_PER_ELEMENT
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Offline windowed-sinc conversion. Caller keeps source PCM; no input mutation or browser APIs. */
export async function normalizeHarmonicPcm(
  samples: Float32Array,
  sourceRate: number,
  signal?: AbortSignal,
  onProgress?: (progress: number) => void,
): Promise<Float32Array> {
  signal?.throwIfAborted()
  if (!Number.isInteger(sourceRate) || sourceRate < 8000 || sourceRate > 192000 || !samples.length) throw new Error('Áudio vazio ou sample rate inválido.')
  if (samples.length / sourceRate > 300) throw new Error('Analise trechos de até 5 minutos para preservar a memória do dispositivo.')
  for (let offset = 0; offset < samples.length; offset += 262144) {
    if (!samples.subarray(offset, offset + 262144).every(Number.isFinite)) throw new Error('O áudio contém amostras inválidas (NaN/Infinity).')
    if (offset > 0) { await yieldToUi(); signal?.throwIfAborted() }
  }
  if (sourceRate === HARMONIC_SAMPLE_RATE) return samples
  const ratio = sourceRate / HARMONIC_SAMPLE_RATE
  // The low-pass cutoff follows the lower Nyquist limit; 5% guard band makes
  // this a real anti-alias filter when downsampling, not linear interpolation.
  const cutoff = Math.min(1, HARMONIC_SAMPLE_RATE / sourceRate) * .95
  const taps = HALF_TAPS * 2
  const kernel = new Float64Array(PHASE_COUNT * taps)
  for (let phase = 0; phase < PHASE_COUNT; phase += 1) {
    let total = 0
    for (let tap = 0; tap < taps; tap += 1) {
      const distance = phase / PHASE_COUNT - (tap - HALF_TAPS + 1)
      const argument = Math.PI * distance * cutoff
      const weight = Math.abs(distance) < HALF_TAPS
        ? cutoff * (Math.abs(argument) < 1e-12 ? 1 : Math.sin(argument) / argument) * (.5 + .5 * Math.cos(Math.PI * distance / HALF_TAPS)) : 0
      kernel[phase * taps + tap] = weight
      total += weight
    }
    for (let tap = 0; tap < taps; tap += 1) kernel[phase * taps + tap] = kernel[phase * taps + tap]! / total
    if (phase % 256 === 255) { await yieldToUi(); signal?.throwIfAborted() }
  }
  // Keep even sub-sample-duration input nonempty; rounding differs by at most
  // one output sample and the engine retains the original duration metadata.
  const output = new Float32Array(Math.max(1, Math.round(samples.length / ratio)))
  for (let start = 0; start < output.length; start += OUTPUT_CHUNK) {
    const end = Math.min(output.length, start + OUTPUT_CHUNK)
    for (let index = start; index < end; index += 1) {
      const position = index * ratio
      const center = Math.floor(position)
      const phase = Math.min(PHASE_COUNT - 1, Math.floor((position - center) * PHASE_COUNT))
      let value = 0
      for (let tap = 0; tap < taps; tap += 1) value += (samples[center + tap - HALF_TAPS + 1] ?? 0) * kernel[phase * taps + tap]!
      output[index] = value
    }
    onProgress?.(end / output.length)
    await yieldToUi()
    signal?.throwIfAborted()
  }
  return output
}
