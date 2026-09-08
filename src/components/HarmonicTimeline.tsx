import type { BeatEstimate, ChordEvent, HarmonicSection } from '../types/harmonicAnalysis'

export function HarmonicWaveform({ values }: { values: number[] }) {
  if (!values.length) return null
  const points = values.map((value, index) => `${index ? 'L' : 'M'} ${index / Math.max(1, values.length - 1) * 1000} ${60 - value * 52}`).join(' ')
  const mirror = values.map((_, reverseIndex) => {
    const index = values.length - 1 - reverseIndex
    return `L ${index / Math.max(1, values.length - 1) * 1000} ${60 + values[index]! * 52}`
  }).join(' ')
  return <svg className="decipher-waveform" viewBox="0 0 1000 120" preserveAspectRatio="none" role="img" aria-label="Forma de onda do áudio analisado"><path d={`${points} ${mirror} Z`} /></svg>
}

function time(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(Math.round(milliseconds) / 1000))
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
      {!events.length && <p className="empty-copy">Nenhum acorde consolidado. Tente um trecho com harmonia mais audível.</p>}
      {sections.map((section) => (
        <section key={section.id} className="harmonic-section">
          <header><strong>{section.name}</strong><span>{time(section.startMs)}–{time(section.endMs)}</span><small>repetição harmônica · {Math.round(section.confidence * 100)}%</small></header>
          <div className="chord-event-grid">
            {events.slice(section.startEventIndex, section.endEventIndex + 1).map((event) => (
              <button key={event.id} className={`${selectedId === event.id ? 'selected' : ''} ${event.needsReview ? 'needs-review' : ''}`} onClick={() => onSelect(event)}>
                <strong>{event.chord}</strong><span>{time(event.startMs)}–{time(event.endMs)}</span><small>{Math.round(event.confidence * 100)}%{event.needsReview ? ' · revisar' : ''}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export function HarmonicChordSheet({ events, sections, beat, keyLabel }: {
  events: ChordEvent[]
  sections: HarmonicSection[]
  beat: BeatEstimate
  keyLabel: string
}) {
  return <article className="harmonic-chord-sheet">
    <h2>Cifra harmônica</h2><p>Tom: {keyLabel}{beat.bpm ? ` · ${beat.bpm} BPM estimados` : ''}</p>
    <p className="reliability-note">Cada barra separa um evento harmônico. A posição dos tempos fortes e os compassos ainda precisam de revisão.</p>
    {!events.length && <p>Nenhum evento disponível para a cifra.</p>}
    {sections.map((section) => {
      const symbols = events.slice(section.startEventIndex, section.endEventIndex + 1).map((event) => `${event.chord === 'N' ? '—' : event.chord}${event.needsReview ? '*' : ''}`)
      const rows = Array.from({ length: Math.ceil(symbols.length / 4) }, (_, index) => `| ${symbols.slice(index * 4, index * 4 + 4).join(' | ')} |`)
      return <section key={section.id}><h3>[{section.name}]</h3>{rows.map((row, index) => <pre key={index}>{row}</pre>)}</section>
    })}
    {events.some((event) => event.needsReview) && <small>* Acorde indicado para revisão.</small>}
  </article>
}
