import type { MusicalPitch, PitchDetection } from '../types/music'
import { frequencyToMidi, frequencyToMusicalPitch } from '../music/noteUtils'

export interface PitchStabilizerOptions {
  minimumConfidence?: number
  medianWindow?: number
  changeConfirmationFrames?: number
  hysteresisSemitones?: number
  referenceA4?: number
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

export class PitchStabilizer {
  private readonly minimumConfidence: number
  private readonly medianWindow: number
  private readonly changeConfirmationFrames: number
  private readonly hysteresisSemitones: number
  private readonly referenceA4: number
  private recent: PitchDetection[] = []
  private currentMidi: number | null = null
  private candidateMidi: number | null = null
  private candidateFrames = 0
  private missingFrames = 0

  constructor(options: PitchStabilizerOptions = {}) {
    this.minimumConfidence = options.minimumConfidence ?? 0.72
    this.medianWindow = options.medianWindow ?? 5
    this.changeConfirmationFrames = options.changeConfirmationFrames ?? 3
    this.hysteresisSemitones = options.hysteresisSemitones ?? 0.58
    this.referenceA4 = options.referenceA4 ?? 440
  }

  update(detection: PitchDetection | null): MusicalPitch | null {
    if (!detection || detection.confidence < this.minimumConfidence) {
      this.missingFrames += 1
      if (this.missingFrames >= 5) {
        this.recent = []
        this.resetPitchState()
      }
      return null
    }

    this.missingFrames = 0
    this.recent.push(detection)
    if (this.recent.length > this.medianWindow) this.recent.shift()

    const smoothedFrequency = median(this.recent.map((item) => item.frequency))
    const exactMidi = frequencyToMidi(smoothedFrequency, this.referenceA4)
    const nearestMidi = Math.round(exactMidi)

    if (this.currentMidi === null) {
      this.confirmCandidate(nearestMidi)
      if (this.candidateFrames < this.changeConfirmationFrames) return null
      this.currentMidi = nearestMidi
      this.candidateMidi = null
      this.candidateFrames = 0
    } else if (Math.abs(exactMidi - this.currentMidi) > this.hysteresisSemitones) {
      this.confirmCandidate(nearestMidi)
      if (this.candidateFrames >= this.changeConfirmationFrames) {
        this.currentMidi = nearestMidi
        this.candidateMidi = null
        this.candidateFrames = 0
        this.recent = this.recent.slice(-3)
      }
    } else {
      this.candidateMidi = null
      this.candidateFrames = 0
    }

    const musical = frequencyToMusicalPitch(smoothedFrequency, this.referenceA4)
    const displayMidi = this.currentMidi ?? musical.midi
    const display = displayMidi === musical.midi
      ? musical
      : frequencyToMusicalPitch(
        this.referenceA4 * 2 ** ((displayMidi - 69) / 12),
        this.referenceA4,
      )

    return {
      ...detection,
      frequency: smoothedFrequency,
      confidence: this.recent.reduce((sum, item) => sum + item.confidence, 0) / this.recent.length,
      midi: displayMidi,
      note: display.note,
      noteName: display.noteName,
      octave: display.octave,
      theoreticalFrequency: display.theoreticalFrequency,
      cents: 1200 * Math.log2(smoothedFrequency / display.theoreticalFrequency),
      stable: this.candidateMidi === null,
    }
  }

  reset(): void {
    this.recent = []
    this.resetPitchState()
  }

  private confirmCandidate(midi: number): void {
    if (this.candidateMidi === midi) this.candidateFrames += 1
    else {
      this.candidateMidi = midi
      this.candidateFrames = 1
    }
  }

  private resetPitchState(): void {
    this.currentMidi = null
    this.candidateMidi = null
    this.candidateFrames = 0
  }
}
