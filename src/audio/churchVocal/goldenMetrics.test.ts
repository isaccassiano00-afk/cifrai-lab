import { describe, expect, it } from 'vitest'
import type { OfflineAnalysisResult } from '../offlineAnalyzer'
import type { SongRecognitionCandidate } from '../../types/song'
import { evaluateChurchVocal, validateChurchFixture, type ChurchVocalFixture, type RecognitionCheckpoint } from './goldenMetrics'
const fixture: ChurchVocalFixture = { audioFile: 'authorized.wav', catalogFile: 'songs.json', category: 'A', recordingContext: 'voice-clean', authorization: 'Unit-test metadata, not a real recording', songId: 'song', referenceKey: 'F', performedKey: 'G', expectedTransposition: 2, expectedMelodyIntervals: [], pitch: [{ startMs: 0, endMs: 1000, frequencyHz: 440 }], notes: [{ startMs: 0, endMs: 1000, midi: 69 }] }
const empty: OfflineAnalysisResult = { durationMs: 1000, notes: [], trace: [], rejectedEvents: [], keyEstimate: { status: 'insufficient', primary: null, alternatives: [], evidenceMs: 0, noteCount: 0 }, metrics: { samplesProcessed: 48000, framesProcessed: 10, averageProcessingMs: 0, maxProcessingMs: 0, averagePitchIntervalMs: 100 }, latency: { audioBufferLatencyMs: 85, pitchAnalysisLatencyMs: 0, melodyStabilizationLatencyMs: 128, uiLatencyMs: null } }
const voice: OfflineAnalysisResult = { ...empty, trace: Array.from({ length: 10 }, (_, index) => ({ timestamp: index * 100, rawFrequency: 440, rawMidi: 69, rawConfidence: .9, rms: .2, stabilizedMidi: 69, stabilizedNote: 'A4', accepted: true, rejectionReason: null })), notes: [{ timestamp: 0, midi: 69, note: 'A4', noteName: 'A', octave: 4, averageFrequency: 440, averageCents: 0, durationMs: 1000, confidence: .9 }] }
const candidate: SongRecognitionCandidate = { songId: 'song', versionId: 'v1', title: 'Reference', matchScore: .9, fingerprintScore: .9, alignmentScore: .9, margin: .3, matchedStartIndex: 0, matchedEndIndex: 6, transposition: 2, transpositionConfidence: .9, performanceKey: 'G' }
const checkpoint = (item = candidate): RecognitionCheckpoint => ({ timestampMs: 800, recognition: { status: 'recognized', locked: item, candidates: [item], queryEventCount: 7, processingTimeMs: 1, candidateChanges: 0 } })

describe('métricas vocais — matemática, não gravação de igreja', () => {
  it('mede pitch/eventos e tom por alinhamento, com TTR em tempo de áudio', () => {
    const metrics = evaluateChurchVocal(voice, fixture, [checkpoint()])
    expect(metrics).toMatchObject({ voicedFramePrecision: 1, voicedFrameRecall: 1, pitchAccuracy50Cents: 1, noteEventPrecision: 1, noteEventRecall: 1, melodyEventErrorRate: 0, songRecognitionTop1: 1, transpositionAccuracy: 1, performanceKeyAccuracy: 1, timeToRecognitionMs: 800, falseRecognitionRate: 0 })
  })
  it('falhas de detecção não viram acertos nem latência zero', () => {
    const metrics = evaluateChurchVocal(empty, fixture, [])
    expect(metrics).toMatchObject({ voicedFramePrecision: null, voicedFrameRecall: 0, pitchAccuracy50Cents: 0, noteEventPrecision: null, noteEventRecall: 0, melodyEventErrorRate: 1, timeToRecognitionMs: null, transpositionAccuracy: 0 })
  })
  it('marca falso reconhecimento em negativo e não inventa métricas de pitch sem voz', () => {
    const metrics = evaluateChurchVocal(voice, { ...fixture, songId: null, referenceKey: null, performedKey: null, expectedTransposition: null, notes: [], pitch: [{ startMs: 0, endMs: 1000, frequencyHz: null }] }, [checkpoint()])
    expect(metrics).toMatchObject({ voicedFramePrecision: 0, voicedFrameRecall: null, pitchAccuracy50Cents: null, noteEventPrecision: 0, noteEventRecall: null, falseRecognitionRate: 1, songRecognitionTop1: null })
  })
  it('exclui lacuna de anotação e exige tolerância real de cinquenta cents', () => {
    const changed = { ...voice, trace: voice.trace.map((frame) => ({ ...frame, rawFrequency: 440 * 2 ** (51 / 1200) })) }
    expect(evaluateChurchVocal(changed, { ...fixture, pitch: [{ startMs: 200, endMs: 700, frequencyHz: 440 }] }, []).pitchAccuracy50Cents).toBe(0)
    expect(evaluateChurchVocal(voice, { ...fixture, pitch: [{ startMs: 200, endMs: 700, frequencyHz: 440 }] }, []).annotatedDurationMs).toBe(500)
  })
  it('não corresponde uma nota detectada a dois eventos de referência', () => {
    const metrics = evaluateChurchVocal(voice, { ...fixture, notes: [{ startMs: 0, endMs: 100, midi: 69 }, { startMs: 100, endMs: 1000, midi: 69 }] }, [])
    expect(metrics.matchedNoteCount).toBe(1)
    expect(metrics.noteEventRecall).toBe(.5)
  })
  it('não usa estimador livre para salvar uma identificação errada', () => {
    expect(evaluateChurchVocal(voice, fixture, [checkpoint({ ...candidate, songId: 'wrong' })])).toMatchObject({ transpositionAccuracy: 0, performanceKeyAccuracy: 0, falseRecognitionRate: 1 })
    expect(() => validateChurchFixture({ ...fixture, performedKey: 'A' })).toThrow('transposição')
    expect(() => validateChurchFixture({ ...fixture, authorization: '' })).toThrow('autorização')
  })
  it('recusa ground truth incompleto em vez de convertê-lo em evidência', () => {
    expect(() => validateChurchFixture({ ...fixture, pitch: [{ startMs: 0, endMs: 1000 }] })).toThrow('Frequência')
    expect(() => validateChurchFixture({ ...fixture, notes: [{ startMs: 0, endMs: 1000 }] })).toThrow('Nota')
    expect(() => validateChurchFixture({ ...fixture, pitch: [null] })).toThrow('objeto')
    expect(() => validateChurchFixture({ ...fixture, songId: null })).toThrow('Negativos')
    expect(evaluateChurchVocal(empty, fixture, []).correctRecognitionCoverage).toBe(0)
  })
})
