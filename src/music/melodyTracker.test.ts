import { describe, expect, it } from 'vitest'
import type { MusicalPitch } from '../types/music'
import { MelodyTracker } from './melodyTracker'

const pitch = (midi: number, note: string, timestamp: number): MusicalPitch => ({
  timestamp,
  midi,
  note,
  noteName: note.slice(0, -1),
  octave: Number(note.at(-1)),
  frequency: midi === 69 ? 440 : 392,
  theoreticalFrequency: midi === 69 ? 440 : 392,
  cents: 0,
  confidence: 0.9,
  rms: 0.1,
  processingTimeMs: 1,
  stable: true,
})

describe('MelodyTracker', () => {
  it('consolida frames repetidos em um evento musical', () => {
    const tracker = new MelodyTracker({ minimumDurationMs: 100 })
    tracker.update(pitch(69, 'A4', 0), 0)
    tracker.update(pitch(69, 'A4', 80), 80)
    tracker.update(pitch(69, 'A4', 180), 180)
    tracker.update(pitch(67, 'G4', 220), 220)
    const history = tracker.getHistory(false)
    expect(history).toHaveLength(1)
    expect(history[0]?.note).toBe('A4')
    expect(history[0]?.durationMs).toBe(180)
    expect(history[0]?.confidence).toBeCloseTo(0.9)
  })

  it('rejeita eventos curtos e fecha nota após silêncio', () => {
    const tracker = new MelodyTracker({ minimumDurationMs: 120, releaseMs: 200 })
    tracker.update(pitch(69, 'A4', 0), 0)
    tracker.update(pitch(69, 'A4', 60), 60)
    tracker.update(null, 300)
    expect(tracker.getHistory(false)).toHaveLength(0)
  })
})
