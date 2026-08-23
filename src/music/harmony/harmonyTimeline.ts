import type { HarmonyEvent, SongSection, SongVersion } from '../../types/song'

export interface HarmonyPosition {
  section: SongSection | null
  current: HarmonyEvent | null
  next: HarmonyEvent | null
  progress: number
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function harmonyAt(version: SongVersion, eventIndex: number): HarmonyPosition {
  const ordered = [...version.harmony].sort((left, right) => left.startEventIndex - right.startEventIndex)
  const current = ordered.find((event) => eventIndex >= event.startEventIndex && eventIndex <= event.endEventIndex) ?? null
  const next = ordered.find((event) => event.startEventIndex > (current?.endEventIndex ?? eventIndex)) ?? null
  const section = version.sections.find((item) => eventIndex >= item.startEventIndex && eventIndex <= item.endEventIndex) ?? null
  const progress = current
    ? clamp((eventIndex - current.startEventIndex + 1) / Math.max(1, current.endEventIndex - current.startEventIndex + 1))
    : 0
  return { section, current, next, progress }
}
