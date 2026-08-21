import { describe, expect, it } from 'vitest'
import { YinPitchDetector } from './yinPitchDetector'

function sine(frequency: number, sampleRate = 48_000, size = 4096): Float32Array {
  return Float32Array.from({ length: size }, (_, index) => 0.7 * Math.sin(2 * Math.PI * frequency * index / sampleRate))
}

describe('YinPitchDetector', () => {
  it.each([220, 261.63, 329.63, 440])('detecta seno de %f Hz', (frequency) => {
    const result = new YinPitchDetector().detect(sine(frequency), 48_000, 0)
    expect(result).not.toBeNull()
    expect(result?.frequency).toBeCloseTo(frequency, 1)
    expect(result?.confidence).toBeGreaterThan(0.8)
  })

  it('rejeita silêncio', () => {
    expect(new YinPitchDetector().detect(new Float32Array(4096), 48_000, 0)).toBeNull()
  })
})
