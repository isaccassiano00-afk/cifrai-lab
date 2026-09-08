import type { MusicalPitch, PitchDetection } from '../types/music'
import type { VocalSignalDiagnostics } from '../types/churchVocal'
import { calculateRms } from './noiseGate'

/** Observability only. No DSP/gate threshold is changed without real vocal A/B data. */
export class VocalSignalMonitor {
  private quietRms: number[] = []
  reset() { this.quietRms = [] }
  inspect(frame: Float32Array, raw: PitchDetection | null, pitch: MusicalPitch | null): VocalSignalDiagnostics {
    const rms = calculateRms(frame)
    let peak = 0, clipped = 0
    for (const value of frame) { peak = Math.max(peak, Math.abs(value)); if (Math.abs(value) >= .98) clipped += 1 }
    if (!raw || raw.confidence < .72) {
      this.quietRms.push(rms)
      if (this.quietRms.length > 128) this.quietRms.shift()
    }
    const sorted = [...this.quietRms].sort((a, b) => a - b)
    const accepted = Boolean(pitch?.stable)
    return { rms, noiseFloorRms: sorted.length >= 8 ? sorted[Math.floor(sorted.length * .2)]! : null,
      clippingRatio: clipped / Math.max(1, frame.length), peak,
      vad: !raw ? 'unvoiced-or-noise' : raw.confidence >= .72 ? 'periodic-candidate' : 'uncertain',
      rawFrequency: raw?.frequency ?? null, rawConfidence: raw?.confidence ?? 0,
      stabilizedNote: pitch?.note ?? null, accepted,
      rejectionReason: !raw ? 'noise-or-unvoiced' : raw.confidence < .72 ? 'low-confidence' : !pitch?.stable ? 'hysteresis-pending' : null }
  }
}
