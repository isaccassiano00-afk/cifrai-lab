import type { OfflineAnalysisResult } from '../offlineAnalyzer'
import type { RecognitionSnapshot } from '../../types/song'
import { parseChord } from '../../music/harmony/chordParser'

export interface ChurchVocalFixture {
  audioFile: string
  catalogFile: string
  category: string
  recordingContext: 'voice-clean' | 'voice-environment' | 'church'
  authorization: string
  songId: string | null
  referenceKey: string | null
  performedKey: string | null
  expectedTransposition: number | null
  expectedMelodyIntervals: number[]
  pitch: Array<{ startMs: number; endMs: number; frequencyHz: number | null }>
  notes: Array<{ startMs: number; endMs: number; midi: number }>
}
export interface RecognitionCheckpoint { timestampMs: number; recognition: RecognitionSnapshot }
const ratio = (correct: number, total: number) => total ? correct / total : null
const keyId = (key: string) => {
  if (!/^[A-G](?:#|b)?m?$/.test(key)) throw new Error('Tom deve usar tônica e m opcional (ex.: F, Gm).')
  const parsed = parseChord(key)
  return `${parsed.rootPitchClass}:${parsed.suffix}`
}

export function validateChurchFixture(input: unknown): ChurchVocalFixture {
  if (!input || typeof input !== 'object') throw new Error('Fixture vocal deve ser objeto.')
  const value = input as ChurchVocalFixture
  if (typeof value.category !== 'string' || !/^[A-O]$/.test(value.category) || !['voice-clean', 'voice-environment', 'church'].includes(value.recordingContext)) throw new Error('Categoria A–O/contexto de gravação obrigatório.')
  if (typeof value.authorization !== 'string' || !value.authorization.trim()) throw new Error('Documente a autorização da gravação.')
  if (typeof value.audioFile !== 'string' || typeof value.catalogFile !== 'string') throw new Error('audioFile e catalogFile obrigatórios.')
  if (value.songId !== null && (typeof value.songId !== 'string' || !value.songId)) throw new Error('songId deve identificar a música ou ser null para negativo.')
  if (value.songId !== null) {
    if (typeof value.referenceKey !== 'string' || typeof value.performedKey !== 'string' || !Number.isInteger(value.expectedTransposition)) throw new Error('Referência, tom executado e transposição exigidos para música conhecida.')
    keyId(value.referenceKey)
    const reference = parseChord(value.referenceKey)
    const expectedKey = `${((reference.rootPitchClass + value.expectedTransposition!) % 12 + 12) % 12}:${reference.suffix}`
    if (expectedKey !== keyId(value.performedKey)) throw new Error('Tom executado não corresponde à transposição anotada.')
  } else if (value.referenceKey !== null || value.performedKey !== null || value.expectedTransposition !== null) {
    throw new Error('Negativos exigem referência, tom e transposição nulos.')
  }
  if (!Array.isArray(value.expectedMelodyIntervals) || value.expectedMelodyIntervals.some((number) => !Number.isInteger(number))) throw new Error('Intervalos melódicos inválidos.')
  if (!Array.isArray(value.pitch) || !value.pitch.length || !Array.isArray(value.notes)) throw new Error('Anote pitch (inclusive silêncio explícito) e notas.')
  for (const intervals of [value.pitch, value.notes]) {
    let lastEnd = 0
    for (const item of intervals) {
      if (!item || typeof item !== 'object') throw new Error('Cada anotação deve ser um objeto.')
      if (!Number.isFinite(item.startMs) || !Number.isFinite(item.endMs) || item.startMs < lastEnd || item.endMs <= item.startMs) throw new Error('Tempos devem ser milissegundos, ordenados e sem sobreposição.')
      lastEnd = item.endMs
      if (intervals === value.pitch && (!('frequencyHz' in item) || (item.frequencyHz !== null && (typeof item.frequencyHz !== 'number' || !Number.isFinite(item.frequencyHz) || item.frequencyHz <= 0)))) throw new Error('Frequência anotada inválida.')
      if (intervals === value.notes && (!('midi' in item) || !Number.isInteger(item.midi) || item.midi < 0 || item.midi > 127)) throw new Error('Nota anotada inválida.')
    }
  }
  return value
}

export function editDistance(left: number[], right: number[]): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  left.forEach((item, row) => {
    const current = [row + 1]
    right.forEach((other, column) => current.push(Math.min(previous[column + 1]! + 1, current[column]! + 1, previous[column]! + Number(item !== other))))
    previous = current
  })
  return previous[right.length]!
}

export function evaluateChurchVocal(result: OfflineAnalysisResult, truth: ChurchVocalFixture, checkpoints: RecognitionCheckpoint[]) {
  validateChurchFixture(truth)
  const hopMs = result.metrics.averagePitchIntervalMs
  let annotatedMs = 0, voicedMs = 0, predictedVoicedMs = 0, trueVoicedMs = 0, accuratePitchMs = 0
  for (const reference of truth.pitch) {
    annotatedMs += reference.endMs - reference.startMs
    if (reference.frequencyHz !== null) voicedMs += reference.endMs - reference.startMs
    for (const frame of result.trace) {
      const overlap = Math.max(0, Math.min(reference.endMs, frame.timestamp + hopMs) - Math.max(reference.startMs, frame.timestamp))
      if (!frame.accepted || !overlap) continue
      predictedVoicedMs += overlap
      if (reference.frequencyHz !== null) {
        trueVoicedMs += overlap
        if (frame.rawFrequency && Math.abs(1200 * Math.log2(frame.rawFrequency / reference.frequencyHz)) <= 50) accuratePitchMs += overlap
      }
    }
  }
  // Ordered one-to-one event assignment: same MIDI and onset within 200 ms.
  let previous = Array<number>(result.notes.length + 1).fill(0)
  for (const expected of truth.notes) {
    const current = [0]
    result.notes.forEach((actual, index) => {
      const matches = expected.midi === actual.midi && Math.abs(expected.startMs - actual.timestamp) <= 200
      current.push(Math.max(previous[index + 1]!, current[index]!, previous[index]! + Number(matches)))
    })
    previous = current
  }
  const matchedNotes = previous[result.notes.length]!
  const predictedMidi = result.notes.map((note) => note.midi)
  const last = checkpoints.at(-1)?.recognition
  const rankedSongs = [...new Set(last?.candidates.map((candidate) => candidate.songId) ?? [])]
  const locked = last?.locked
  const correctLock = locked?.songId === truth.songId && truth.songId !== null
  const firstCorrect = checkpoints.find((checkpoint) => truth.songId !== null && checkpoint.recognition.locked?.songId === truth.songId)
  return {
    voicedFramePrecision: ratio(trueVoicedMs, predictedVoicedMs), voicedFrameRecall: ratio(trueVoicedMs, voicedMs),
    pitchAccuracy50Cents: ratio(accuratePitchMs, voicedMs),
    noteEventPrecision: ratio(matchedNotes, result.notes.length), noteEventRecall: ratio(matchedNotes, truth.notes.length),
    melodyEventErrorRate: ratio(editDistance(truth.notes.map((note) => note.midi), predictedMidi), truth.notes.length),
    melodyIntervalErrorRate: ratio(editDistance(truth.expectedMelodyIntervals, predictedMidi.slice(1).map((midi, index) => midi - predictedMidi[index]!)), truth.expectedMelodyIntervals.length),
    songRecognitionTop1: truth.songId === null ? null : Number(rankedSongs[0] === truth.songId),
    songRecognitionTop3: truth.songId === null ? null : Number(rankedSongs.slice(0, 3).includes(truth.songId)),
    transpositionAccuracy: truth.songId === null ? null : Number(correctLock && locked?.transposition === truth.expectedTransposition),
    performanceKeyAccuracy: truth.songId === null ? null : Number(correctLock && locked?.performanceKey && keyId(locked.performanceKey) === keyId(truth.performedKey!)),
    timeToRecognitionMs: firstCorrect?.timestampMs ?? null,
    falseRecognitionRate: Number(checkpoints.some((checkpoint) => checkpoint.recognition.locked && checkpoint.recognition.locked.songId !== truth.songId)),
    correctRecognitionCoverage: truth.songId === null ? null : Number(correctLock),
    annotatedDurationMs: annotatedMs, voicedDurationMs: voicedMs, matchedNoteCount: matchedNotes,
    missedNoteCount: truth.notes.length - matchedNotes, extraNoteCount: result.notes.length - matchedNotes,
  }
}
