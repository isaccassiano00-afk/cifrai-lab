import { MelodyTracker } from '../music/melodyTracker'
import { detectKey } from '../music/keyDetector'
import type { KeyEstimate, MelodyNote, MusicalPitch, ProcessingMetrics } from '../types/music'
import type { PitchDetector } from './PitchDetector'
import { PitchStabilizer } from './pitchStabilizer'
import { YinPitchDetector } from './yinPitchDetector'

export interface OfflineAnalysisResult {
  notes: MelodyNote[]
  keyEstimate: KeyEstimate
  metrics: ProcessingMetrics
  durationMs: number
}

export interface OfflineAnalysisUpdate {
  progress: number
  pitch: MusicalPitch | null
  notes: MelodyNote[]
  keyEstimate: KeyEstimate
}

export async function analyzeSamples(
  samples: Float32Array,
  sampleRate: number,
  onUpdate?: (update: OfflineAnalysisUpdate) => void,
  detector: PitchDetector = new YinPitchDetector(),
): Promise<OfflineAnalysisResult> {
  const frameSize = 4096
  const hopSize = 2048
  const stabilizer = new PitchStabilizer()
  const tracker = new MelodyTracker()
  let frames = 0
  let totalProcessingMs = 0
  let maxProcessingMs = 0

  for (let offset = 0; offset + frameSize <= samples.length; offset += hopSize) {
    const timestamp = (offset / sampleRate) * 1000
    const startedAt = performance.now()
    const detection = detector.detect(samples.subarray(offset, offset + frameSize), sampleRate, timestamp)
    const pitch = stabilizer.update(detection)
    tracker.update(pitch?.stable ? pitch : null, timestamp)
    const elapsed = performance.now() - startedAt
    totalProcessingMs += elapsed
    maxProcessingMs = Math.max(maxProcessingMs, elapsed)
    frames += 1

    if (frames % 12 === 0) {
      const notes = tracker.getHistory(true)
      const keyEstimate = detectKey(notes)
      onUpdate?.({ progress: Math.min(1, (offset + frameSize) / samples.length), pitch, notes, keyEstimate })
    }
    if (frames % 120 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }

  tracker.flush((samples.length / sampleRate) * 1000)
  const notes = tracker.getHistory(false)
  const keyEstimate = detectKey(notes)
  return {
    notes,
    keyEstimate,
    durationMs: (samples.length / sampleRate) * 1000,
    metrics: {
      samplesProcessed: samples.length,
      framesProcessed: frames,
      averageProcessingMs: frames > 0 ? totalProcessingMs / frames : 0,
      maxProcessingMs,
      averagePitchIntervalMs: (hopSize / sampleRate) * 1000,
    },
  }
}

const NOTE_FREQUENCIES: Record<string, number> = {
  C4: 261.63, D4: 293.66, E4: 329.63, 'F#4': 369.99, G4: 392, A4: 440, B4: 493.88, C5: 523.25,
}

export function createSyntheticMelody(
  notes = ['G4', 'A4', 'B4', 'C5', 'B4', 'A4', 'G4'],
  sampleRate = 48_000,
): Float32Array {
  const noteDuration = 0.52
  const gapDuration = 0.07
  const totalSamples = Math.floor(notes.length * (noteDuration + gapDuration) * sampleRate)
  const samples = new Float32Array(totalSamples)
  let cursor = 0
  for (const note of notes) {
    const frequency = NOTE_FREQUENCIES[note] ?? 440
    const noteSamples = Math.floor(noteDuration * sampleRate)
    for (let index = 0; index < noteSamples; index += 1) {
      const time = index / sampleRate
      const envelope = Math.min(1, index / (sampleRate * 0.025), (noteSamples - index) / (sampleRate * 0.04))
      const vibrato = 1 + 0.0022 * Math.sin(2 * Math.PI * 5.1 * time)
      samples[cursor + index] = envelope * (
        0.62 * Math.sin(2 * Math.PI * frequency * vibrato * time)
        + 0.16 * Math.sin(2 * Math.PI * frequency * 2 * time)
      )
    }
    cursor += noteSamples + Math.floor(gapDuration * sampleRate)
  }
  return samples
}
