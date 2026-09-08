import { normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from '../melody/subsequenceDtwMatcher'
import { songVersionToReference } from '../music/matching/songRecognitionEngine'
import type { MelodySequence } from '../types/melodyMatching'
import type { HarmonyEvent, LivePositionSnapshot, Song, SongSection, SongVersion } from '../types/song'
import { detectAlignedTransposition } from './transpositionDetector'

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function median(values: number[]): number {
  if (!values.length) return 1
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)] ?? 1
}

function atPosition<T extends { startEventIndex: number; endEventIndex: number }>(items: T[], position: number): T | null {
  return items.find((item) => position >= item.startEventIndex && position <= item.endEventIndex) ?? null
}

function afterPosition(items: HarmonyEvent[], position: number): HarmonyEvent | null {
  return [...items].sort((left, right) => left.startEventIndex - right.startEventIndex)
    .find((item) => item.startEventIndex > position) ?? null
}

export class LivePositionTracker {
  private readonly matcher = new SubsequenceDtwMelodyMatcher({ minimumQueryEvents: 5 })
  private readonly reference
  private position: number | null = null
  private confidence = 0
  private failures = 0
  private recoveryCandidate: number | null = null
  private recoveryHits = 0
  private resyncCount = 0
  private lastRecovery: string | null = null
  private confirmedTransposition = 0

  constructor(private readonly song: Song, private readonly version: SongVersion) {
    this.reference = songVersionToReference(song, version)
  }

  reset(countAsResync = true): void {
    this.position = null
    this.confidence = 0
    this.failures = 0
    this.recoveryCandidate = null
    this.recoveryHits = 0
    this.confirmedTransposition = 0
    if (countAsResync) {
      this.resyncCount += 1
      this.lastRecovery = new Date().toISOString()
    } else {
      this.resyncCount = 0
      this.lastRecovery = null
    }
  }

  previousChord(): void {
    const ordered = [...this.version.harmony].sort((left, right) => left.startEventIndex - right.startEventIndex)
    const currentIndex = ordered.findIndex((event) => this.position !== null && this.position >= event.startEventIndex && this.position <= event.endEventIndex)
    const target = ordered[Math.max(0, currentIndex - 1)]
    if (target) this.position = target.startEventIndex
  }

  nextChord(): void {
    const target = afterPosition(this.version.harmony, this.position ?? -1)
    if (target) this.position = target.startEventIndex
  }

  update(query: MelodySequence, nowMs = performance.now()): LivePositionSnapshot {
    const startedAt = performance.now()
    const lastNote = query.normalizedEvents.at(-1)
    const silenceMs = lastNote ? Math.max(0, nowMs - (lastNote.timestamp + lastNote.durationMs)) : Number.POSITIVE_INFINITY
    if (query.events.length < this.matcher.minimumQueryEvents) return this.snapshot('searching', query, 1, 0, this.confirmedTransposition, startedAt)
    if (silenceMs > 900 && this.position !== null) return this.snapshot('paused', query, 1, 0, this.confirmedTransposition, startedAt)

    const evaluation = this.matcher.evaluate(query, [this.reference])
    const match = evaluation.best
    if (!match || match.similarity < 0.55) {
      this.failures += 1
      if (this.failures >= 3) this.confidence *= 0.65
      return this.snapshot(this.position === null ? 'searching' : this.confidence < 0.35 ? 'lost' : 'uncertain', query, 1, match?.normalizedCost ?? 1, this.confirmedTransposition, startedAt)
    }
    this.failures = 0
    const candidate = match.matchedEndIndex
    const largeJump = this.position !== null && Math.abs(candidate - this.position) > 6
    if (largeJump) {
      if (this.recoveryCandidate !== null && Math.abs(candidate - this.recoveryCandidate) <= 1) this.recoveryHits += 1
      else {
        this.recoveryCandidate = candidate
        this.recoveryHits = 1
      }
      if (this.recoveryHits >= 2 && match.similarity >= 0.78) {
        this.position = candidate
        this.recoveryCandidate = null
        this.recoveryHits = 0
        this.resyncCount += 1
        this.lastRecovery = new Date().toISOString()
      }
    } else {
      this.position = candidate
      this.recoveryCandidate = null
      this.recoveryHits = 0
    }
    this.confidence = match.similarity
    const tempoRatios = match.alignmentPairs.flatMap((pair) => {
      const performance = query.events[pair.queryIndex]
      const reference = this.reference.sequence.events[pair.referenceIndex]
      return performance && reference ? [performance.durationMs / Math.max(1, reference.durationMs)] : []
    })
    const tempoFactor = clamp(median(tempoRatios), 0.35, 2.5)
    const transposition = detectAlignedTransposition(query, this.reference.sequence, match)
    // A pause or an unconfirmed recovery supplies no new key evidence.
    if (this.position === candidate && match.similarity >= 0.7) this.confirmedTransposition = transposition.semitones
    return this.snapshot(this.position === null ? 'searching' : match.similarity >= 0.7 ? 'synced' : 'uncertain', query, tempoFactor, match.normalizedCost, this.confirmedTransposition, startedAt)
  }

  private snapshot(
    status: LivePositionSnapshot['status'],
    query: MelodySequence,
    tempoFactor: number,
    alignmentCost: number,
    transposition: number,
    startedAt: number,
  ): LivePositionSnapshot {
    const position = this.position
    const currentSection: SongSection | null = position === null ? null : atPosition(this.version.sections, position)
    const currentChord: HarmonyEvent | null = position === null ? null : atPosition(this.version.harmony, position)
    const nextChord = position === null ? null : afterPosition(this.version.harmony, currentChord?.endEventIndex ?? position)
    const progressWithinChord = currentChord && position !== null
      ? clamp((position - currentChord.startEventIndex + 1) / Math.max(1, currentChord.endEventIndex - currentChord.startEventIndex + 1))
      : 0
    return {
      status,
      referenceEventIndex: position,
      performanceEventIndex: query.events.length ? query.events.length - 1 : null,
      tempoFactor,
      transposition,
      alignmentCost,
      confidence: this.confidence,
      currentSection,
      currentChord,
      nextChord,
      progressWithinChord,
      resyncCount: this.resyncCount,
      lastRecovery: this.lastRecovery,
      processingTimeMs: performance.now() - startedAt,
    }
  }
}

export function songVersionToSequence(version: SongVersion): MelodySequence {
  return normalizeMelodyEvents(version.melody.map((event) => ({
    timestamp: event.startMs,
    midi: event.midi,
    note: `${event.noteName}${event.octave}`,
    noteName: event.noteName,
    octave: event.octave,
    averageFrequency: event.meanFrequency,
    averageCents: event.meanCents,
    durationMs: event.durationMs,
    confidence: event.confidence,
  })))
}
