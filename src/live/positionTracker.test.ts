import { describe, expect, it } from 'vitest'
import { createTechnicalDataset } from '../library/testDataset'
import { melodyNotesFromMidi, normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { LivePositionTracker } from './positionTracker'

function query(midi: number[], duration = 500) {
  return normalizeMelodyEvents(melodyNotesFromMidi(midi, Array(midi.length).fill(duration)))
}

describe('LivePositionTracker', () => {
  const song = createTechnicalDataset()[0]!
  const version = song.versions[0]!

  it('mantém tom e transposição neutros antes de receber evidência', () => {
    const tracker = new LivePositionTracker(song, version)
    const snapshot = tracker.update(query([]))
    expect(snapshot.status).toBe('searching')
    expect(snapshot.transposition).toBe(0)
    expect(snapshot.referenceEventIndex).toBeNull()
    expect(snapshot.currentChord).toBeNull()
  })

  it('não conta o início normal como ressincronização', () => {
    const tracker = new LivePositionTracker(song, version)
    tracker.reset(false)
    expect(tracker.update(query([])).resyncCount).toBe(0)
    tracker.reset()
    expect(tracker.update(query([])).resyncCount).toBe(1)
  })

  it('acompanha posição e adapta fator de andamento', () => {
    const tracker = new LivePositionTracker(song, version)
    const snapshot = tracker.update(query([67, 69, 71, 74, 71, 69, 67, 71], 250), 2_000)
    expect(snapshot.status).toBe('synced')
    expect(snapshot.referenceEventIndex).not.toBeNull()
    expect(snapshot.tempoFactor).toBeLessThan(1)
    expect(snapshot.currentChord).not.toBeNull()
  })

  it('não avança uma nota sustentada por relógio e entra em pausa', () => {
    const tracker = new LivePositionTracker(song, version)
    const phrase = query([60, 62, 64, 67, 64, 62, 60, 64])
    const first = tracker.update(phrase, 4_000)
    const held = tracker.update(phrase, 4_400)
    const paused = tracker.update(phrase, 5_500)
    expect(held.referenceEventIndex).toBe(first.referenceEventIndex)
    expect(paused.status).toBe('paused')
  })

  it('preserva a transposição confirmada em pausa longa e retoma no mesmo tom', () => {
    const tracker = new LivePositionTracker(song, version)
    const midi = [62, 64, 66, 69, 66, 64, 62, 66]
    const phrase = query(midi)
    const confirmed = tracker.update(phrase, 4_000)
    expect(confirmed.status).toBe('synced')
    expect(confirmed.transposition).toBe(2)
    const paused = tracker.update(phrase, 64_000)
    expect(paused.status).toBe('paused')
    expect(paused.transposition).toBe(2)
    expect(paused.referenceEventIndex).toBe(confirmed.referenceEventIndex)

    const resumed = normalizeMelodyEvents(melodyNotesFromMidi(midi).map((note) => ({ ...note, timestamp: note.timestamp + 64_000 })))
    const afterPause = tracker.update(resumed, 68_000)
    expect(afterPause.status).toBe('synced')
    expect(afterPause.transposition).toBe(2)
  })

  it('não troca o tom com eventos insuficientes e limpa a confirmação no reset', () => {
    const tracker = new LivePositionTracker(song, version)
    tracker.update(query([62, 64, 66, 69, 66, 64, 62, 66]), 4_000)
    expect(tracker.update(query([]), 64_000).transposition).toBe(2)
    tracker.reset(false)
    expect(tracker.update(query([])).transposition).toBe(0)
  })

  it('recupera retorno ao início após repetir trecho', () => {
    const tracker = new LivePositionTracker(song, version)
    tracker.update(query([64, 65, 67, 72, 67, 65, 64, 62]), 4_000)
    const repeated = query([60, 62, 64, 67, 64, 62, 60, 64])
    tracker.update(repeated, 4_000)
    const recovered = tracker.update(repeated, 4_000)
    expect(recovered.referenceEventIndex).toBeLessThan(10)
    expect(recovered.resyncCount).toBeGreaterThanOrEqual(1)
  })
})
