import { calculateRms } from './noiseGate'
import type { PitchDetector, PitchDetectorOptions } from './PitchDetector'
import type { PitchDetection } from '../types/music'

const DEFAULTS = {
  minFrequency: 75,
  maxFrequency: 1_100,
  threshold: 0.14,
  minimumRms: 0.008,
}

export class YinPitchDetector implements PitchDetector {
  readonly name = 'YIN (CMNDF)'
  private readonly options: Required<PitchDetectorOptions>
  private difference = new Float32Array(0)

  constructor(options: PitchDetectorOptions = {}) {
    this.options = { ...DEFAULTS, ...options }
  }

  detect(buffer: Float32Array, sampleRate: number, timestamp = performance.now()): PitchDetection | null {
    const startedAt = performance.now()
    const rms = calculateRms(buffer)
    if (rms < this.options.minimumRms || buffer.length < 32) return null

    const minTau = Math.max(2, Math.floor(sampleRate / this.options.maxFrequency))
    const maxTau = Math.min(
      Math.floor(sampleRate / this.options.minFrequency),
      Math.floor(buffer.length / 2),
    )
    if (this.difference.length < maxTau + 1) {
      this.difference = new Float32Array(maxTau + 1)
    }
    this.difference.fill(0, 0, maxTau + 1)

    let mean = 0
    for (let index = 0; index < buffer.length; index += 1) mean += buffer[index] ?? 0
    mean /= buffer.length

    for (let tau = 1; tau <= maxTau; tau += 1) {
      let sum = 0
      const limit = buffer.length - tau
      for (let index = 0; index < limit; index += 1) {
        const delta = (buffer[index] ?? 0) - mean - ((buffer[index + tau] ?? 0) - mean)
        sum += delta * delta
      }
      this.difference[tau] = sum
    }

    let runningSum = 0
    this.difference[0] = 1
    for (let tau = 1; tau <= maxTau; tau += 1) {
      runningSum += this.difference[tau] ?? 0
      this.difference[tau] = runningSum === 0 ? 1 : ((this.difference[tau] ?? 0) * tau) / runningSum
    }

    let tauEstimate = -1
    for (let tau = minTau; tau <= maxTau; tau += 1) {
      if ((this.difference[tau] ?? 1) < this.options.threshold) {
        while (tau + 1 <= maxTau && (this.difference[tau + 1] ?? 1) < (this.difference[tau] ?? 1)) {
          tau += 1
        }
        tauEstimate = tau
        break
      }
    }

    if (tauEstimate < 0) {
      let bestValue = 1
      for (let tau = minTau; tau <= maxTau; tau += 1) {
        const value = this.difference[tau] ?? 1
        if (value < bestValue) {
          bestValue = value
          tauEstimate = tau
        }
      }
      if (bestValue > 0.32) return null
    }

    const refinedTau = this.parabolicInterpolation(tauEstimate, maxTau)
    const frequency = sampleRate / refinedTau
    if (!Number.isFinite(frequency) || frequency < this.options.minFrequency || frequency > this.options.maxFrequency) {
      return null
    }

    const periodicity = 1 - Math.min(1, this.difference[tauEstimate] ?? 1)
    const energyFactor = Math.min(1, Math.max(0, (rms - this.options.minimumRms) / 0.035))
    const confidence = Math.max(0, Math.min(1, periodicity * (0.82 + energyFactor * 0.18)))

    return {
      frequency,
      confidence,
      rms,
      timestamp,
      processingTimeMs: performance.now() - startedAt,
    }
  }

  private parabolicInterpolation(tau: number, maxTau: number): number {
    if (tau <= 1 || tau >= maxTau) return tau
    const previous = this.difference[tau - 1] ?? 0
    const current = this.difference[tau] ?? 0
    const next = this.difference[tau + 1] ?? 0
    const denominator = 2 * (2 * current - next - previous)
    if (Math.abs(denominator) < Number.EPSILON) return tau
    return tau + (next - previous) / denominator
  }
}
