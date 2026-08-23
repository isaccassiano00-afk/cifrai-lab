import { melodyNotesFromMidi, normalizeMelodyEvents } from '../../melody/melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from '../../melody/subsequenceDtwMatcher'
import type { MelodyReference, MelodySequence } from '../../types/melodyMatching'
import type { RecognitionSnapshot, Song, SongRecognitionCandidate, SongVersion } from '../../types/song'
import { transposeKeyName } from '../harmony/chordParser'
import { createMelodyFingerprint, fingerprintSimilarity } from './melodyFingerprint'

export function songVersionToReference(song: Song, version: SongVersion): MelodyReference {
  const notes = melodyNotesFromMidi(
    version.melody.map((event) => event.midi),
    version.melody.map((event) => event.durationMs),
  ).map((note, index) => ({
    ...note,
    timestamp: version.melody[index]?.startMs ?? note.timestamp,
    confidence: version.melody[index]?.confidence ?? 1,
    averageCents: version.melody[index]?.meanCents ?? 0,
  }))
  return {
    id: version.id,
    name: song.title,
    ...(song.artist ? { artist: song.artist } : {}),
    referenceKey: version.canonicalKey,
    originalEvents: notes,
    sequence: normalizeMelodyEvents(notes),
    createdAt: version.createdAt,
  }
}

interface IndexedVersion {
  song: Song
  version: SongVersion
  reference: MelodyReference
  fingerprint: ReturnType<typeof createMelodyFingerprint>
}

export class ProgressiveSongRecognizer {
  private readonly matcher = new SubsequenceDtwMelodyMatcher({ minimumQueryEvents: 5 })
  private indexed: IndexedVersion[] = []
  private lockedVersionId: string | null = null
  private pendingVersionId: string | null = null
  private pendingHits = 0
  private candidateChanges = 0

  setLibrary(songs: Song[]): void {
    this.indexed = songs.flatMap((song) => song.versions
      .filter((version) => version.validated && version.melody.length >= 5)
      .map((version) => {
        const reference = songVersionToReference(song, version)
        return { song, version, reference, fingerprint: createMelodyFingerprint(reference.sequence) }
      }))
    if (!this.indexed.some((item) => item.version.id === this.lockedVersionId)) this.reset()
  }

  reset(): void {
    this.lockedVersionId = null
    this.pendingVersionId = null
    this.pendingHits = 0
    this.candidateChanges = 0
  }

  evaluate(query: MelodySequence): RecognitionSnapshot {
    const startedAt = performance.now()
    if (query.events.length < this.matcher.minimumQueryEvents || !this.indexed.length) {
      return {
        status: 'insufficient', candidates: [], locked: null, queryEventCount: query.events.length,
        processingTimeMs: performance.now() - startedAt, candidateChanges: this.candidateChanges,
      }
    }
    const queryFingerprint = createMelodyFingerprint(query)
    const fingerprinted = this.indexed.map((item) => ({ ...item, fingerprintScore: fingerprintSimilarity(queryFingerprint, item.fingerprint) }))
      .sort((left, right) => right.fingerprintScore - left.fingerprintScore)
    const shortlist = fingerprinted.slice(0, Math.min(24, fingerprinted.length))
    const aligned = this.matcher.match(query, shortlist.map((item) => item.reference))
    const candidates = aligned.map((result): SongRecognitionCandidate => {
      const indexed = shortlist.find((item) => item.version.id === result.referenceId)!
      const fingerprintScore = indexed.fingerprintScore
      const matchScore = result.similarity * 0.86 + fingerprintScore * 0.14
      return {
        songId: indexed.song.id,
        versionId: indexed.version.id,
        title: indexed.song.title,
        ...(indexed.song.artist ? { artist: indexed.song.artist } : {}),
        matchScore,
        fingerprintScore,
        alignmentScore: result.similarity,
        margin: 0,
        matchedStartIndex: result.matchedStartIndex,
        matchedEndIndex: result.matchedEndIndex,
        transposition: result.estimatedTransposition,
        transpositionConfidence: result.transpositionConfidence,
        performanceKey: transposeKeyName(indexed.version.canonicalKey, result.estimatedTransposition),
      }
    }).sort((left, right) => right.matchScore - left.matchScore)
    candidates.forEach((candidate, index) => { candidate.margin = candidate.matchScore - (candidates[index + 1]?.matchScore ?? 0) })
    const best = candidates[0] ?? null
    const lockedCandidate = candidates.find((candidate) => candidate.versionId === this.lockedVersionId) ?? null
    const recognitionEvidence = best && best.matchScore >= 0.8 && best.margin >= 0.1 && best.transpositionConfidence >= 0.65
    if (recognitionEvidence) {
      if (best.versionId === this.pendingVersionId) this.pendingHits += 1
      else {
        this.pendingVersionId = best.versionId
        this.pendingHits = 1
      }
      const maySwitch = !lockedCandidate || best.versionId === this.lockedVersionId || best.matchScore >= lockedCandidate.matchScore + 0.1
      if (this.pendingHits >= (this.lockedVersionId ? 3 : 2) && maySwitch) {
        if (this.lockedVersionId && this.lockedVersionId !== best.versionId) this.candidateChanges += 1
        this.lockedVersionId = best.versionId
      }
    } else {
      this.pendingHits = 0
      this.pendingVersionId = null
      if (lockedCandidate && lockedCandidate.matchScore < 0.58) this.lockedVersionId = null
    }
    const locked = candidates.find((candidate) => candidate.versionId === this.lockedVersionId) ?? null
    let status: RecognitionSnapshot['status'] = 'searching'
    if (locked) status = 'recognized'
    else if (best && best.matchScore >= 0.62) status = 'possible'
    else if (query.events.length >= 8) status = 'unknown'
    return {
      status,
      candidates,
      locked,
      queryEventCount: query.events.length,
      processingTimeMs: performance.now() - startedAt,
      candidateChanges: this.candidateChanges,
    }
  }
}
