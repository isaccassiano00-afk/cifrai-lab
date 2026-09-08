import { describe, expect, it } from 'vitest'
import { processingSettings, vocalCaptureConstraints } from './vocalCaptureProfiles'
import { VocalSignalMonitor } from './vocalSignalMonitor'
import { MelodyTracker } from '../music/melodyTracker'
import { frequencyToMusicalPitch } from '../music/noteUtils'

describe('perfis vocais e telemetria (engenharia, não validação de igreja)', () => {
  it('solicita preferências não obrigatórias e permite A/B por processamento', () => {
    expect(vocalCaptureConstraints('CHURCH_VOCAL')).toMatchObject({ audio: { echoCancellation: { ideal: false }, noiseSuppression: { ideal: false }, autoGainControl: { ideal: false } } })
    expect(vocalCaptureConstraints('VOICE_PROCESSED', { autoGainControl: false })).toMatchObject({ audio: { echoCancellation: { ideal: true }, autoGainControl: { ideal: false } } })
    expect(processingSettings({ echoCancellation: true })).toEqual({ echoCancellation: true })
  })
  it('mede RMS mesmo sem pitch e preserva clipping/noise floor separado do gate', () => {
    const monitor = new VocalSignalMonitor()
    const silence = new Float32Array(4096).fill(.005)
    for (let index = 0; index < 8; index += 1) monitor.inspect(silence, null, null)
    const frame = new Float32Array(4096).fill(1)
    const trace = monitor.inspect(frame, null, null)
    expect(trace.clippingRatio).toBe(1)
    expect(trace.rms).toBe(1)
    expect(trace.noiseFloorRms).toBeCloseTo(.005)
    expect(trace.accepted).toBe(false)
    expect(trace.vad).toBe('unvoiced-or-noise')
    monitor.reset()
    expect(monitor.inspect(silence, null, null).noiseFloorRms).toBeNull()
  })
  it('parar a captura não transforma um candidato transitório em nota longa', () => {
    const tracker = new MelodyTracker()
    tracker.update({ ...frequencyToMusicalPitch(440), frequency: 440, confidence: .9, rms: .2, timestamp: 0, processingTimeMs: 0, stable: true })
    expect(tracker.flush(3000)).toBeNull()
    expect(tracker.getHistory()).toHaveLength(0)
    expect(tracker.getRejectedEvents()[0]?.reason).toBe('transient-too-short')
  })
})
