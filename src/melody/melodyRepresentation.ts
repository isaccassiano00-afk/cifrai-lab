import { getPitchClass, midiToFrequency, midiToNoteParts } from '../music/noteUtils'
import type { MelodyContour, MelodyReference, MelodySequence } from '../types/melodyMatching'
import type { MelodyNote } from '../types/music'

export interface MelodyNormalizationOptions {
  minimumDurationMs?: number
  minimumConfidence?: number
  ornamentMaximumMs?: number
  ornamentDurationRatio?: number
}

const DEFAULT_OPTIONS: Required<MelodyNormalizationOptions> = {
  minimumDurationMs: 100,
  minimumConfidence: 0.65,
  ornamentMaximumMs: 180,
  ornamentDurationRatio: 0.45,
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function median(values: number[]): number {
  if (!values.length) return 1
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2) return sorted[middle] ?? 1
  return ((sorted[middle - 1] ?? 1) + (sorted[middle] ?? 1)) / 2
}

function contourFor(interval: number | null): MelodyContour {
  if (interval === null || interval === 0) return 'same'
  return interval > 0 ? 'up' : 'down'
}

function mergeNotes(left: MelodyNote, right: MelodyNote): MelodyNote {
  const totalDuration = Math.max(1, left.durationMs + right.durationMs)
  const leftWeight = Math.max(1, left.durationMs) / totalDuration
  const rightWeight = Math.max(1, right.durationMs) / totalDuration
  const midi = Math.round(left.midi * leftWeight + right.midi * rightWeight)
  const noteParts = midiToNoteParts(midi)
  return {
    timestamp: Math.min(left.timestamp, right.timestamp),
    midi,
    note: noteParts.note,
    noteName: noteParts.noteName,
    octave: noteParts.octave,
    averageFrequency: left.averageFrequency * leftWeight + right.averageFrequency * rightWeight,
    averageCents: left.averageCents * leftWeight + right.averageCents * rightWeight,
    durationMs: totalDuration,
    confidence: left.confidence * leftWeight + right.confidence * rightWeight,
  }
}

function mergeConsecutiveEqual(notes: MelodyNote[]): { notes: MelodyNote[]; merged: number } {
  const result: MelodyNote[] = []
  let merged = 0
  for (const note of notes) {
    const previous = result.at(-1)
    if (previous && previous.midi === note.midi) {
      result[result.length - 1] = mergeNotes(previous, note)
      merged += 1
    } else {
      result.push({ ...note })
    }
  }
  return { notes: result, merged }
}

function reduceOrnaments(
  notes: MelodyNote[],
  options: Required<MelodyNormalizationOptions>,
): { notes: MelodyNote[]; merged: number } {
  const result = [...notes]
  let merged = 0
  let index = 1
  while (index < result.length - 1) {
    const previous = result[index - 1]
    const current = result[index]
    const next = result[index + 1]
    if (!previous || !current || !next) break
    const neighborMedian = median([previous.durationMs, next.durationMs])
    const isShort = current.durationMs <= options.ornamentMaximumMs
      && current.durationMs <= neighborMedian * options.ornamentDurationRatio
    const returnsToSameNote = previous.midi === next.midi
    const adjacentStep = Math.min(Math.abs(current.midi - previous.midi), Math.abs(current.midi - next.midi)) <= 1
    if (isShort && (returnsToSameNote || adjacentStep)) {
      if (returnsToSameNote) {
        result.splice(index - 1, 3, mergeNotes(mergeNotes(previous, current), next))
        merged += 2
        index = Math.max(1, index - 1)
      } else if (previous.durationMs >= next.durationMs) {
        result.splice(index - 1, 2, mergeNotes(previous, current))
        merged += 1
      } else {
        result.splice(index, 2, mergeNotes(current, next))
        merged += 1
      }
      continue
    }
    index += 1
  }
  return { notes: result, merged }
}

export function normalizeMelodyEvents(
  sourceEvents: MelodyNote[],
  providedOptions: MelodyNormalizationOptions = {},
): MelodySequence {
  const options = { ...DEFAULT_OPTIONS, ...providedOptions }
  const originalEvents = sourceEvents.map((event) => ({ ...event }))
  const filtered = originalEvents.filter((event) => (
    Number.isFinite(event.midi)
    && event.durationMs >= options.minimumDurationMs
    && event.confidence >= options.minimumConfidence
  ))
  const equalMerged = mergeConsecutiveEqual(filtered)
  const ornamentReduced = reduceOrnaments(equalMerged.notes, options)
  const normalizedEvents = mergeConsecutiveEqual(ornamentReduced.notes).notes
  const medianDurationMs = median(normalizedEvents.map((event) => event.durationMs))
  const events = normalizedEvents.map((event, index) => {
    const previous = normalizedEvents[index - 1]
    const interval = previous ? event.midi - previous.midi : null
    const centsStability = 1 - clamp(Math.abs(event.averageCents) / 50, 0, 1)
    return {
      sourceIndex: index,
      midi: event.midi,
      pitchClass: getPitchClass(event.midi),
      interval,
      contour: contourFor(interval),
      durationMs: event.durationMs,
      relativeDuration: clamp(event.durationMs / Math.max(1, medianDurationMs), 0.2, 5),
      timestamp: event.timestamp,
      confidence: clamp(event.confidence, 0, 1),
      stability: clamp(event.confidence * 0.75 + centsStability * 0.25, 0, 1),
    }
  })
  const mergedEventCount = equalMerged.merged + ornamentReduced.merged + Math.max(0, ornamentReduced.notes.length - normalizedEvents.length)
  return {
    originalEvents,
    normalizedEvents,
    events,
    midi: events.map((event) => event.midi),
    pitchClasses: events.map((event) => event.pitchClass),
    intervals: events.slice(1).map((event) => event.interval ?? 0),
    contour: events.slice(1).map((event) => event.contour),
    normalizedDurations: events.map((event) => event.relativeDuration),
    normalization: {
      inputEventCount: originalEvents.length,
      outputEventCount: normalizedEvents.length,
      removedEventCount: originalEvents.length - filtered.length,
      mergedEventCount,
      medianDurationMs,
    },
  }
}

export function createMelodyReference(
  name: string,
  events: MelodyNote[],
  options: { artist?: string; referenceKey?: string; id?: string; createdAt?: string } = {},
): MelodyReference {
  const normalizedName = name.trim()
  if (!normalizedName) throw new Error('A referência precisa de um nome.')
  const sequence = normalizeMelodyEvents(events)
  if (sequence.events.length < 4) throw new Error('A referência precisa de pelo menos quatro eventos válidos.')
  return {
    id: options.id ?? crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: normalizedName,
    ...(options.artist?.trim() ? { artist: options.artist.trim() } : {}),
    ...(options.referenceKey ? { referenceKey: options.referenceKey } : {}),
    originalEvents: sequence.originalEvents,
    sequence,
    createdAt: options.createdAt ?? new Date().toISOString(),
  }
}

export function melodyNotesFromMidi(
  midi: number[],
  durationsMs: number[] = [],
  confidence = 1,
): MelodyNote[] {
  let timestamp = 0
  return midi.map((value, index) => {
    const roundedMidi = Math.round(value)
    const durationMs = Math.max(100, durationsMs[index] ?? 500)
    const parts = midiToNoteParts(roundedMidi)
    const event: MelodyNote = {
      timestamp,
      midi: roundedMidi,
      note: parts.note,
      noteName: parts.noteName,
      octave: parts.octave,
      averageFrequency: midiToFrequency(roundedMidi),
      averageCents: 0,
      durationMs,
      confidence: clamp(confidence, 0, 1),
    }
    timestamp += durationMs
    return event
  })
}

export function restoreMelodyReference(value: unknown): MelodyReference {
  if (!value || typeof value !== 'object') throw new Error('JSON de referência inválido.')
  const input = value as Partial<MelodyReference>
  const record = value as Record<string, unknown>
  const midi = Array.isArray(record.midi) ? record.midi.filter((item): item is number => typeof item === 'number') : []
  const durations = Array.isArray(record.durationsMs)
    ? record.durationsMs.filter((item): item is number => typeof item === 'number')
    : []
  const originalEvents = Array.isArray(input.originalEvents)
    ? input.originalEvents
    : melodyNotesFromMidi(midi, durations)
  if (typeof input.name !== 'string' || !originalEvents.length) {
    throw new Error('A referência importada precisa de name e originalEvents, ou de uma sequência midi.')
  }
  return createMelodyReference(input.name, originalEvents, {
    artist: typeof input.artist === 'string' ? input.artist : undefined,
    referenceKey: typeof input.referenceKey === 'string' ? input.referenceKey : undefined,
    id: typeof input.id === 'string' ? input.id : undefined,
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : undefined,
  })
}
