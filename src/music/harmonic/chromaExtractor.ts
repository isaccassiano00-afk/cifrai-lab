import { fftMagnitude, hannWindow } from './fft'

export interface HarmonicFeatures {
  chroma: number[]
  hpcp: number[]
  bassChroma: number[]
  spectrum: number[]
  rms: number
  spectralFlux: number
}

function normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0))
  return norm > 1e-9 ? values.map((value) => value / norm) : values.map(() => 0)
}

function addPitchClass(target: number[], midi: number, weight: number): void {
  const lower = Math.floor(midi)
  const fraction = midi - lower
  const lowerClass = ((lower % 12) + 12) % 12
  const upperClass = (lowerClass + 1) % 12
  target[lowerClass] = (target[lowerClass] ?? 0) + weight * (1 - fraction)
  target[upperClass] = (target[upperClass] ?? 0) + weight * fraction
}

export class ChromaExtractor {
  private readonly window: Float32Array
  private previousMagnitude: Float32Array | null = null

  constructor(readonly frameSize = 4096) {
    this.window = hannWindow(frameSize)
  }

  reset(): void {
    this.previousMagnitude = null
  }

  extract(frame: Float32Array, sampleRate: number): HarmonicFeatures {
    const magnitude = fftMagnitude(frame, this.window)
    const chroma = Array<number>(12).fill(0)
    const hpcp = Array<number>(12).fill(0)
    const bassChroma = Array<number>(12).fill(0)
    const spectrum = Array<number>(48).fill(0)
    let squareSum = 0
    let flux = 0
    for (let index = 0; index < frame.length; index += 1) squareSum += (frame[index] ?? 0) ** 2

    for (let bin = 2; bin < magnitude.length - 2; bin += 1) {
      const frequency = (bin * sampleRate) / this.frameSize
      if (frequency < 45 || frequency > 5000) continue
      const raw = magnitude[bin] ?? 0
      const localMean = ((magnitude[bin - 2] ?? 0) + (magnitude[bin - 1] ?? 0) + raw + (magnitude[bin + 1] ?? 0) + (magnitude[bin + 2] ?? 0)) / 5
      const whitened = Math.sqrt(Math.max(0, raw - localMean * 0.35)) / Math.sqrt(Math.max(55, frequency))
      if (whitened <= 0) continue
      const midi = 69 + 12 * Math.log2(frequency / 440)
      addPitchClass(chroma, midi, whitened)
      addPitchClass(hpcp, midi, whitened * (frequency < 1400 ? 1 : 0.65))
      if (frequency <= 320) addPitchClass(bassChroma, midi, whitened * 1.5)
      const spectrumBand = Math.max(0, Math.min(47, Math.floor(Math.log2(frequency / 45) / Math.log2(5000 / 45) * 48)))
      spectrum[spectrumBand] = (spectrum[spectrumBand] ?? 0) + Math.sqrt(raw)
      if (this.previousMagnitude) flux += Math.max(0, raw - (this.previousMagnitude[bin] ?? 0))
    }
    const totalMagnitude = magnitude.reduce((sum, value) => sum + value, 0)
    this.previousMagnitude = magnitude
    return {
      chroma: normalize(chroma),
      hpcp: normalize(hpcp),
      bassChroma: normalize(bassChroma),
      spectrum: normalize(spectrum),
      rms: Math.sqrt(squareSum / Math.max(1, frame.length)),
      spectralFlux: totalMagnitude > 0 ? flux / totalMagnitude : 0,
    }
  }
}
