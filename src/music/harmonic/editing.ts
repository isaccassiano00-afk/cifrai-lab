import type { ChordEvent, HarmonicSection, PolyphonicKeyCandidate, PolyphonicKeyEstimate } from '../../types/harmonicAnalysis'
import { parseDetectedChord } from './chordVocabulary'
import { parseChord, pitchClassName, preferFlatsForKey, transposeChord, transposeKeyName } from '../harmony/chordParser'
import { detectHarmonicSections } from './structureDetector'

export const replaceChord = (events: ChordEvent[], id: string, chord: string): ChordEvent[] => events.map((event) => event.id === id ? { ...event, chord, ...parseDetectedChord(chord), needsReview: false } : event)
export const deleteChord = (events: ChordEvent[], id: string): ChordEvent[] => events.filter((event) => event.id !== id)
export function mergeChordWithNext(events: ChordEvent[], id: string): ChordEvent[] {
  const index = events.findIndex((event) => event.id === id)
  if (index < 0 || index >= events.length - 1) return events
  const current = events[index]!, next = events[index + 1]!
  const confidence = (current.confidence * current.durationMs + next.confidence * next.durationMs) / Math.max(1, current.durationMs + next.durationMs)
  return [...events.slice(0, index), { ...current, endMs: next.endMs, durationMs: next.endMs - current.startMs, frameCount: current.frameCount + next.frameCount, confidence, needsReview: current.needsReview || next.needsReview }, ...events.slice(index + 2)]
}
export function splitChord(events: ChordEvent[], id: string): ChordEvent[] {
  const index = events.findIndex((event) => event.id === id)
  if (index < 0) return events
  const event = events[index]!
  const midpoint = (event.startMs + event.endMs) / 2
  if (event.durationMs < 300) return events
  const leftFrames = Math.floor(event.frameCount / 2)
  const left = { ...event, id: `${event.id}-a`, endMs: midpoint, durationMs: midpoint - event.startMs, frameCount: leftFrames }
  const right = { ...event, id: `${event.id}-b`, startMs: midpoint, durationMs: event.endMs - midpoint, frameCount: event.frameCount - leftFrames }
  return [...events.slice(0, index), left, right, ...events.slice(index + 1)]
}
export const transposeEvents = (events: ChordEvent[], semitones: number, targetKey = 'C'): ChordEvent[] => events.map((event) => {
  if (event.chord === 'N') return event
  const chord = transposeChord(event.chord, semitones, targetKey)
  return { ...event, chord, ...parseDetectedChord(chord) }
})
export const renameSection = (sections: HarmonicSection[], id: string, name: string): HarmonicSection[] => sections.map((section) => section.id === id && name.trim() ? { ...section, name: name.trim() } : section)

/** Preserve human section names and boundaries while reindexing edited events. */
export function reconcileSections(sections: HarmonicSection[], events: ChordEvent[]): HarmonicSection[] {
  if (!sections.length) return detectHarmonicSections(events)
  const assignments = events.map((event) => {
    let bestIndex = 0
    let bestOverlap = -1
    let bestDistance = Infinity
    sections.forEach((section, index) => {
      const overlap = Math.max(0, Math.min(section.endMs, event.endMs) - Math.max(section.startMs, event.startMs))
      const distance = Math.abs((section.startMs + section.endMs) - (event.startMs + event.endMs))
      if (overlap > bestOverlap || (overlap === bestOverlap && distance < bestDistance)) {
        bestIndex = index; bestOverlap = overlap; bestDistance = distance
      }
    })
    return bestIndex
  })
  return sections.flatMap((section, sectionIndex) => {
    const indices = assignments.flatMap((assigned, index) => assigned === sectionIndex ? [index] : [])
    const startEventIndex = indices[0], endEventIndex = indices.at(-1)
    if (startEventIndex === undefined || endEventIndex === undefined) return []
    return [{ ...section, startEventIndex, endEventIndex, startMs: events[startEventIndex]!.startMs, endMs: events[endEventIndex]!.endMs, signature: indices.map((index) => events[index]!.chord) }]
  })
}

export function retainChordSelection(previous: ChordEvent | null, events: ChordEvent[]): ChordEvent | null {
  if (!previous) return events[0] ?? null
  return events.find((event) => event.id === previous.id)
    ?? events.find((event) => event.startMs <= previous.startMs && event.endMs > previous.startMs)
    ?? events.find((event) => event.startMs >= previous.endMs)
    ?? events.at(-1) ?? null
}

export function transposeHarmonicKey(key: PolyphonicKeyEstimate, semitones: number): PolyphonicKeyEstimate {
  const target = key.primary ? transposeKeyName(key.primary.tonic, semitones) : 'C'
  const transpose = (candidate: PolyphonicKeyCandidate): PolyphonicKeyCandidate => {
    const tonicPitchClass = ((candidate.tonicPitchClass + semitones) % 12 + 12) % 12
    const tonic = pitchClassName(tonicPitchClass, preferFlatsForKey(target))
    return { ...candidate, tonic, tonicPitchClass, label: `${tonic} ${candidate.mode === 'minor' ? 'menor' : 'maior'}` }
  }
  const primary = key.primary ? transpose(key.primary) : null
  const alternatives = key.alternatives.map(transpose)
  return { ...key, primary, alternatives, ambiguityLabel: key.status === 'ambiguous' ? [primary?.label, alternatives[0]?.label].filter(Boolean).join(' / ') : null }
}

export function correctHarmonicKey(key: PolyphonicKeyEstimate, tonic: string, mode: 'major' | 'minor'): PolyphonicKeyEstimate {
  const parsed = parseChord(tonic)
  return { status: 'estimated', primary: { tonic: parsed.root, tonicPitchClass: parsed.rootPitchClass, mode, label: `${parsed.root} ${mode === 'minor' ? 'menor' : 'maior'}`, score: key.primary?.score ?? 0, confidence: key.primary?.confidence ?? 0 }, alternatives: [], ambiguityLabel: null }
}
