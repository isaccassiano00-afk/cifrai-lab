import type { ChordEvent, HarmonicFrame } from '../../types/harmonicAnalysis'
import { parseDetectedChord } from './chordVocabulary'

interface Group { chord: string; start: number; end: number; frames: HarmonicFrame[] }

function identity(chord: string): string {
  const parsed = parseDetectedChord(chord)
  return `${parsed.rootPitchClass ?? 'N'}:${parsed.quality}`
}

function groupFrames(frames: HarmonicFrame[]): Group[] {
  const groups: Group[] = []
  for (const frame of frames) {
    const previous = groups.at(-1)
    if (previous && identity(previous.chord) === identity(frame.selectedChord)) {
      if (previous.chord !== frame.selectedChord) previous.chord = previous.chord.split('/')[0]!
      previous.end = frame.timestampMs + frame.durationMs
      previous.frames.push(frame)
    } else groups.push({ chord: frame.selectedChord, start: frame.timestampMs, end: frame.timestampMs + frame.durationMs, frames: [frame] })
  }
  return groups
}

export function consolidateChordEvents(frames: HarmonicFrame[], minimumDurationMs = 420): ChordEvent[] {
  const groups = groupFrames(frames)
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index]!
    const requiredDuration = group.chord === 'N' ? Math.max(750, minimumDurationMs) : minimumDurationMs
    if (group.end - group.start >= requiredDuration || groups.length === 1) continue
    const previous = groups[index - 1]
    const next = groups[index + 1]
    const target = previous && next && previous.chord === next.chord ? previous
      : !previous ? next : !next ? previous
        : previous.frames.reduce((sum, frame) => sum + frame.confidence, 0) >= next.frames.reduce((sum, frame) => sum + frame.confidence, 0) ? previous : next
    if (!target) continue
    target.frames.push(...group.frames.map((frame) => ({ ...frame, selectedChord: target.chord })))
    target.frames.sort((left, right) => left.timestampMs - right.timestampMs)
    target.start = Math.min(target.start, group.start)
    target.end = Math.max(target.end, group.end)
    groups.splice(index, 1)
    index -= 1
  }
  groups.sort((left, right) => left.start - right.start)
  for (let index = 1; index < groups.length; index += 1) {
    const previous = groups[index - 1]!, current = groups[index]!
    if (identity(previous.chord) !== identity(current.chord)) continue
    previous.end = current.end
    previous.frames.push(...current.frames)
    if (previous.chord !== current.chord) previous.chord = previous.chord.split('/')[0]!
    groups.splice(index, 1)
    index -= 1
  }
  return groups.map((group, index) => {
    const parsed = parseDetectedChord(group.chord)
    const confidence = group.frames.reduce((sum, frame) => sum + frame.confidence, 0) / group.frames.length
    return {
      id: `chord-${index}-${Math.round(group.start)}`,
      startMs: group.start,
      endMs: group.end,
      durationMs: group.end - group.start,
      chord: group.chord,
      ...parsed,
      confidence,
      frameCount: group.frames.length,
      needsReview: confidence < 0.62 || group.end - group.start < 650,
    }
  })
}
