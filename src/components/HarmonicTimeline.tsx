import type { ChordEvent, HarmonicSection } from '../types/harmonicAnalysis'

function time(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function HarmonicTimeline({ events, sections, onSelect, selectedId }: {
  events: ChordEvent[]
  sections: HarmonicSection[]
  onSelect: (event: ChordEvent) => void
  selectedId: string | null
}) {
  return (
    <div className="harmonic-chart">
      {sections.map((section) => (
        <section key={section.id} className="harmonic-section">
          <header><strong>{section.name}</strong><span>{time(section.startMs)}–{time(section.endMs)}</span><small>repetição harmônica · {Math.round(section.confidence * 100)}%</small></header>
          <div className="chord-event-grid">
            {events.slice(section.startEventIndex, section.endEventIndex + 1).map((event) => (
              <button key={event.id} className={`${selectedId === event.id ? 'selected' : ''} ${event.needsReview ? 'needs-review' : ''}`} onClick={() => onSelect(event)}>
                <strong>{event.chord}</strong><span>{time(event.startMs)}</span><small>{Math.round(event.confidence * 100)}%{event.needsReview ? ' · revisar' : ''}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
