import type { ChordEvent, HarmonicSection } from '../../types/harmonicAnalysis'

function similarity(left: string[], right: string[]): number {
  const size = Math.max(left.length, right.length)
  if (!size) return 0
  let equal = 0
  for (let index = 0; index < size; index += 1) if (left[index] === right[index]) equal += 1
  return equal / size
}

export function detectHarmonicSections(events: ChordEvent[], eventsPerSection = 4): HarmonicSection[] {
  if (!events.length) return []
  const sections: HarmonicSection[] = []
  const known: Array<{ name: string; signature: string[] }> = []
  for (let start = 0; start < events.length; start += eventsPerSection) {
    const end = Math.min(events.length, start + eventsPerSection)
    const signature = events.slice(start, end).map((event) => event.chord)
    let bestIndex = -1
    let bestScore = 0
    known.forEach((candidate, index) => {
      const score = similarity(candidate.signature, signature)
      if (score > bestScore) { bestScore = score; bestIndex = index }
    })
    if (bestScore < 0.72) {
      known.push({ name: `Seção ${String.fromCharCode(65 + known.length)}`, signature })
      bestIndex = known.length - 1
      bestScore = 0.55
    }
    sections.push({
      id: `section-${start}`,
      name: known[bestIndex]!.name,
      startMs: events[start]!.startMs,
      endMs: events[end - 1]!.endMs,
      startEventIndex: start,
      endEventIndex: end - 1,
      signature,
      confidence: bestScore,
    })
  }
  return sections
}
