import type { PitchFrameTrace } from '../audio/offlineAnalyzer'
import type { RejectedMelodyEvent } from '../music/melodyTracker'
import type { MelodyNote } from '../types/music'

function points(trace: PitchFrameTrace[], value: (frame: PitchFrameTrace) => number | null, width: number, height: number): string {
  const valid = trace.flatMap((frame, index) => {
    const midi = value(frame)
    if (midi === null) return []
    const x = trace.length <= 1 ? 0 : (index / (trace.length - 1)) * width
    const y = height - ((midi - 36) / 60) * height
    return [`${x.toFixed(1)},${Math.max(0, Math.min(height, y)).toFixed(1)}`]
  })
  return valid.join(' ')
}

export function MelodyTimeline({ trace, notes, rejected }: { trace: PitchFrameTrace[]; notes: MelodyNote[]; rejected: RejectedMelodyEvent[] }) {
  const width = 920
  const height = 180
  const duration = trace.at(-1)?.timestamp ?? 1
  return (
    <section className="timeline-debug">
      <div className="timeline-legend"><span className="raw-line">Pitch bruto</span><span className="stable-line">Pitch estabilizado</span><span className="event-line">Eventos finais</span></div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Pitch bruto versus pitch estabilizado">
        <polyline className="trace-raw" points={points(trace, (frame) => frame.rawMidi, width, height)} />
        <polyline className="trace-stable" points={points(trace, (frame) => frame.stabilizedMidi, width, height)} />
      </svg>
      <div className="event-track">
        {notes.map((note, index) => (
          <span key={`${note.timestamp}-${index}`} style={{ left: `${note.timestamp / duration * 100}%`, width: `${Math.max(2, note.durationMs / duration * 100)}%` }}>
            <strong>{note.note}</strong><small>{Math.round(note.durationMs)} ms · {Math.round(note.confidence * 100)}% · {note.averageCents.toFixed(0)}¢</small>
          </span>
        ))}
      </div>
      <div className="rejection-list">
        <strong>Rejeições</strong>
        <span>{trace.filter((frame) => frame.rejectionReason === 'noise-or-unvoiced').length} frames sem voz/ruído</span>
        <span>{trace.filter((frame) => frame.rejectionReason === 'hysteresis-pending').length} frames aguardando histerese</span>
        <span>{rejected.length} eventos transitórios curtos</span>
      </div>
    </section>
  )
}
