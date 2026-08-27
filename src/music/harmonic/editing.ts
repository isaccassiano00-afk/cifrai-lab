import type { ChordEvent, HarmonicSection } from '../../types/harmonicAnalysis'
import { parseDetectedChord } from './chordVocabulary'
import { transposeChord } from '../harmony/chordParser'

export const replaceChord = (events: ChordEvent[], id: string, chord: string): ChordEvent[] => events.map((event) => event.id === id ? { ...event, chord, ...parseDetectedChord(chord), needsReview: false } : event)
export const deleteChord = (events: ChordEvent[], id: string): ChordEvent[] => events.filter((event) => event.id !== id)
export function mergeChordWithNext(events: ChordEvent[], id: string): ChordEvent[] {
  const index = events.findIndex((event) => event.id === id)
  if (index < 0 || index >= events.length - 1) return events
  const current = events[index]!, next = events[index + 1]!
  return [...events.slice(0, index), { ...current, endMs: next.endMs, durationMs: next.endMs - current.startMs, frameCount: current.frameCount + next.frameCount, confidence: (current.confidence + next.confidence) / 2 }, ...events.slice(index + 2)]
}
export function splitChord(events: ChordEvent[], id: string): ChordEvent[] {
  const index = events.findIndex((event) => event.id === id)
  if (index < 0) return events
  const event = events[index]!
  const midpoint = (event.startMs + event.endMs) / 2
  if (event.durationMs < 300) return events
  const left = { ...event, id: `${event.id}-a`, endMs: midpoint, durationMs: midpoint - event.startMs }
  const right = { ...event, id: `${event.id}-b`, startMs: midpoint, durationMs: event.endMs - midpoint }
  return [...events.slice(0, index), left, right, ...events.slice(index + 1)]
}
export const transposeEvents = (events: ChordEvent[], semitones: number): ChordEvent[] => events.map((event) => event.chord === 'N' ? event : { ...event, chord: transposeChord(event.chord, semitones), ...parseDetectedChord(transposeChord(event.chord, semitones)) })
export const renameSection = (sections: HarmonicSection[], id: string, name: string): HarmonicSection[] => sections.map((section) => section.id === id ? { ...section, name } : section)
