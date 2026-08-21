import type { MelodyNote } from '../types/music'

export function HistoryStrip({ notes }: { notes: MelodyNote[] }) {
  const recent = notes.slice(-12)
  return (
    <section className="panel history-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Memória melódica</p><h2>Notas recentes</h2></div>
        <span>{notes.length} eventos</span>
      </div>
      <div className="note-strip">
        {recent.length === 0 && <p className="empty-copy">Notas estáveis aparecerão aqui.</p>}
        {recent.map((note, index) => (
          <div className="note-chip" key={`${note.timestamp}-${index}`} title={`${Math.round(note.durationMs)} ms · ${Math.round(note.confidence * 100)}%`}>
            <strong>{note.note}</strong>
            <span>{Math.round(note.durationMs)} ms</span>
          </div>
        ))}
      </div>
    </section>
  )
}
