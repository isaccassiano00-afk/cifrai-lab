import type { MelodyNote, MusicalPitch } from '../types/music'

interface ActiveNote {
  startedAt: number
  lastSeenAt: number
  midi: number
  note: MusicalPitch['note']
  noteName: string
  octave: number
  frequencySum: number
  centsSum: number
  confidenceSum: number
  samples: number
}

export interface MelodyTrackerOptions {
  minimumDurationMs?: number
  releaseMs?: number
  maxHistory?: number
}

export interface RejectedMelodyEvent {
  timestamp: number
  durationMs: number
  midi: number
  note: string
  reason: 'transient-too-short'
}

export class MelodyTracker {
  private readonly minimumDurationMs: number
  private readonly releaseMs: number
  private readonly maxHistory: number
  private history: MelodyNote[] = []
  private rejected: RejectedMelodyEvent[] = []
  private active: ActiveNote | null = null

  constructor(options: MelodyTrackerOptions = {}) {
    this.minimumDurationMs = options.minimumDurationMs ?? 120
    this.releaseMs = options.releaseMs ?? 260
    this.maxHistory = options.maxHistory ?? 256
  }

  update(pitch: MusicalPitch | null, timestamp = performance.now()): MelodyNote | null {
    if (!pitch) {
      if (this.active && timestamp - this.active.lastSeenAt >= this.releaseMs) return this.finishActive()
      return null
    }

    if (!this.active) {
      this.active = this.createActive(pitch)
      return null
    }

    if (pitch.midi === this.active.midi) {
      this.active.lastSeenAt = pitch.timestamp
      this.active.frequencySum += pitch.frequency
      this.active.centsSum += pitch.cents
      this.active.confidenceSum += pitch.confidence
      this.active.samples += 1
      return null
    }

    const completed = this.finishActive()
    this.active = this.createActive(pitch)
    return completed
  }

  flush(timestamp = performance.now()): MelodyNote | null {
    // Stopping capture is not further evidence that the last pitch continued.
    if (this.active) this.active.lastSeenAt = Math.min(this.active.lastSeenAt, timestamp)
    return this.finishActive()
  }

  getHistory(includeActive = true): MelodyNote[] {
    const snapshot = [...this.history]
    const active = includeActive ? this.snapshotActive() : null
    if (active && active.durationMs >= this.minimumDurationMs) snapshot.push(active)
    return snapshot
  }

  getRejectedEvents(): RejectedMelodyEvent[] {
    return [...this.rejected]
  }

  reset(): void {
    this.history = []
    this.rejected = []
    this.active = null
  }

  private createActive(pitch: MusicalPitch): ActiveNote {
    return {
      startedAt: pitch.timestamp,
      lastSeenAt: pitch.timestamp,
      midi: pitch.midi,
      note: pitch.note,
      noteName: pitch.noteName,
      octave: pitch.octave,
      frequencySum: pitch.frequency,
      centsSum: pitch.cents,
      confidenceSum: pitch.confidence,
      samples: 1,
    }
  }

  private snapshotActive(): MelodyNote | null {
    if (!this.active) return null
    return {
      timestamp: this.active.startedAt,
      midi: this.active.midi,
      note: this.active.note,
      noteName: this.active.noteName,
      octave: this.active.octave,
      averageFrequency: this.active.frequencySum / this.active.samples,
      averageCents: this.active.centsSum / this.active.samples,
      durationMs: Math.max(0, this.active.lastSeenAt - this.active.startedAt),
      confidence: this.active.confidenceSum / this.active.samples,
    }
  }

  private finishActive(): MelodyNote | null {
    const completed = this.snapshotActive()
    this.active = null
    if (!completed) return null
    if (completed.durationMs < this.minimumDurationMs) {
      this.rejected.push({
        timestamp: completed.timestamp,
        durationMs: completed.durationMs,
        midi: completed.midi,
        note: completed.note,
        reason: 'transient-too-short',
      })
      if (this.rejected.length > this.maxHistory) this.rejected.shift()
      return null
    }
    this.history.push(completed)
    if (this.history.length > this.maxHistory) this.history.shift()
    return completed
  }
}
