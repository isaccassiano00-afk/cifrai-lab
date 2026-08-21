import type { PitchDetection } from '../types/music'

export interface PitchDetector {
  readonly name: string
  detect(buffer: Float32Array, sampleRate: number, timestamp?: number): PitchDetection | null
}

export interface PitchDetectorOptions {
  minFrequency?: number
  maxFrequency?: number
  threshold?: number
  minimumRms?: number
}
