export function calculateRms(buffer: Float32Array): number {
  if (buffer.length === 0) return 0
  let sum = 0
  for (let index = 0; index < buffer.length; index += 1) {
    const sample = buffer[index] ?? 0
    sum += sample * sample
  }
  return Math.sqrt(sum / buffer.length)
}

export function rmsToDb(rms: number): number {
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity
}
