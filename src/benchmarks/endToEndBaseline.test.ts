import { describe, expect, it } from 'vitest'
import { analyzeSamples, createSyntheticMelody } from '../audio/offlineAnalyzer'
import { createSong, midiSequenceToSongEvents } from '../library/models/songFactory'
import { createTechnicalDataset } from '../library/testDataset'
import { LivePositionTracker } from '../live/positionTracker'
import { melodyNotesFromMidi, normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from '../melody/subsequenceDtwMatcher'
import { createMelodyFingerprint } from '../music/matching/melodyFingerprint'
import { ProgressiveSongRecognizer, songVersionToReference } from '../music/matching/songRecognitionEngine'
import type { Song } from '../types/song'

function syntheticSong(index: number): Song {
  const midi = [48 + index % 18]
  for (let step = 1; step < 20; step += 1) {
    let interval = ((index + 5) * (step + 7) * 11) % 13 - 6
    if (!interval) interval = index % 2 ? 3 : -4
    midi.push(Math.max(36, Math.min(88, (midi.at(-1) ?? 60) + interval)))
  }
  return createSong({
    title: `Sintética E2E ${index}`,
    canonicalKey: 'C', mode: 'major', bpmReference: 90,
    melody: midiSequenceToSongEvents(midi, midi.map((_, position) => position % 4 === 2 ? 1.5 : 1), 90, 'synthetic'),
    source: 'test-generated', validated: true, songId: `benchmark-song-${index}`, versionId: `benchmark-version-${index}`,
  })
}

describe('benchmark integrado do produto experimental', () => {
  it('mede áudio, segmentação, fingerprint, busca, DTW e Live', async () => {
    const audio = await analyzeSamples(createSyntheticMelody(), 48_000)
    const target = createTechnicalDataset()[0]!
    const library = [target, ...Array.from({ length: 99 }, (_, index) => syntheticSong(index + 1))]
    const query = normalizeMelodyEvents(melodyNotesFromMidi([62, 64, 66, 69, 66, 64, 62, 66], [450, 450, 450, 900, 450, 450, 450, 900]))

    const segmentationStarted = performance.now()
    for (let iteration = 0; iteration < 500; iteration += 1) normalizeMelodyEvents(query.originalEvents)
    const segmentationAverageMs = (performance.now() - segmentationStarted) / 500

    const fingerprintStarted = performance.now()
    for (let iteration = 0; iteration < 2_000; iteration += 1) createMelodyFingerprint(query)
    const fingerprintAverageMs = (performance.now() - fingerprintStarted) / 2_000

    const reference = songVersionToReference(target, target.versions[0]!)
    const dtw = new SubsequenceDtwMelodyMatcher()
    const dtwStarted = performance.now()
    for (let iteration = 0; iteration < 200; iteration += 1) dtw.match(query, [reference])
    const dtwAverageMs = (performance.now() - dtwStarted) / 200

    const recognizer = new ProgressiveSongRecognizer()
    recognizer.setLibrary(library)
    const recognitionStarted = performance.now()
    let recognition = recognizer.evaluate(query)
    for (let iteration = 1; iteration < 20; iteration += 1) recognition = recognizer.evaluate(query)
    const candidateSearchAverageMs = (performance.now() - recognitionStarted) / 20

    const liveTracker = new LivePositionTracker(target, target.versions[0]!)
    const liveStarted = performance.now()
    let live = liveTracker.update(query, 4_000)
    for (let iteration = 1; iteration < 100; iteration += 1) live = liveTracker.update(query, 4_000)
    const liveAlignmentAverageMs = (performance.now() - liveStarted) / 100

    const metrics = {
      fixture: 'synthetic-end-to-end-v1',
      referenceCount: library.length,
      audio: {
        frames: audio.metrics.framesProcessed,
        notes: audio.notes.length,
        audioBufferLatencyMs: audio.latency.audioBufferLatencyMs,
        pitchAnalysisAverageMs: audio.latency.pitchAnalysisLatencyMs,
        melodyStabilizationEstimateMs: audio.latency.melodyStabilizationLatencyMs,
      },
      segmentationAverageMs,
      fingerprintAverageMs,
      dtwAverageMs,
      candidateSearchAverageMs,
      liveAlignmentAverageMs,
      serializedLibraryBytes: Buffer.byteLength(JSON.stringify(library)),
      recognizedSongId: recognition.locked?.songId ?? null,
      matchScore: recognition.locked?.matchScore ?? 0,
      transposition: recognition.locked?.transposition ?? null,
      performanceKey: recognition.locked?.performanceKey ?? null,
      liveStatus: live.status,
      livePosition: live.referenceEventIndex,
    }
    console.info('[end-to-end-baseline]', JSON.stringify(metrics))
    expect(audio.notes.length).toBeGreaterThanOrEqual(7)
    expect(recognition.locked?.songId).toBe(target.id)
    expect(recognition.locked?.transposition).toBe(2)
    expect(recognition.locked?.performanceKey).toBe('D')
    expect(live.referenceEventIndex).not.toBeNull()
    expect(candidateSearchAverageMs).toBeLessThan(50)
    expect(liveAlignmentAverageMs).toBeLessThan(10)
  })
})
