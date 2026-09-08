import { MelodyTracker, type RejectedMelodyEvent } from '../music/melodyTracker'
import { frequencyToMidi } from '../music/noteUtils'
import { detectKey } from '../music/keyDetector'
import type { KeyEstimate, MelodyNote, MusicalPitch, ProcessingMetrics } from '../types/music'
import type { PitchDetector } from './PitchDetector'
import { PitchStabilizer } from './pitchStabilizer'
import { YinPitchDetector } from './yinPitchDetector'
import { VocalSignalMonitor } from './vocalSignalMonitor'
import type { VocalSignalDiagnostics } from '../types/churchVocal'

export interface OfflineAnalysisResult {
  notes: MelodyNote[]
  keyEstimate: KeyEstimate
  metrics: ProcessingMetrics
  durationMs: number
  trace: PitchFrameTrace[]
  rejectedEvents: RejectedMelodyEvent[]
  latency: PipelineLatencyMetrics
}

export interface PitchFrameTrace {
  vocal?: VocalSignalDiagnostics
  timestamp: number
  rawFrequency: number | null
  rawMidi: number | null
  rawConfidence: number
  rms: number
  stabilizedMidi: number | null
  stabilizedNote: string | null
  accepted: boolean
  rejectionReason: 'noise-or-unvoiced' | 'low-confidence' | 'hysteresis-pending' | null
}

export interface PipelineLatencyMetrics {
  audioBufferLatencyMs: number
  pitchAnalysisLatencyMs: number
  melodyStabilizationLatencyMs: number
  uiLatencyMs: number | null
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
  const monitor = new VocalSignalMonitor()
  let frames = 0
  let totalProcessingMs = 0
  let maxProcessingMs = 0
  const trace: PitchFrameTrace[] = []

  for (let offset = 0; offset + frameSize <= samples.length; offset += hopSize) {
    const timestamp = (offset / sampleRate) * 1000
    const startedAt = performance.now()
    const detection = detector.detect(samples.subarray(offset, offset + frameSize), sampleRate, timestamp)
    const pitch = stabilizer.update(detection)
    const vocal = monitor.inspect(samples.subarray(offset, offset + frameSize), detection, pitch)
    tracker.update(pitch?.stable ? pitch : null, timestamp)
    trace.push({
      vocal,
      timestamp,
      rawFrequency: detection?.frequency ?? null,
      rawMidi: detection ? frequencyToMidi(detection.frequency) : null,
      rawConfidence: detection?.confidence ?? 0,
      rms: vocal.rms,
      stabilizedMidi: pitch?.midi ?? null,
      stabilizedNote: pitch?.note ?? null,
      accepted: Boolean(pitch?.stable),
      rejectionReason: !detection
        ? 'noise-or-unvoiced'
        : detection.confidence < 0.72 ? 'low-confidence' : !pitch?.stable ? 'hysteresis-pending' : null,
    })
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
    trace,
    rejectedEvents: tracker.getRejectedEvents(),
    latency: {
      audioBufferLatencyMs: (frameSize / sampleRate) * 1000,
      pitchAnalysisLatencyMs: frames > 0 ? totalProcessingMs / frames : 0,
      melodyStabilizationLatencyMs: (3 * hopSize / sampleRate) * 1000,
      uiLatencyMs: null,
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
