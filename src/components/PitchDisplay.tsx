import type { MusicalPitch } from '../types/music'

const formatCents = (cents: number) => `${cents >= 0 ? '+' : ''}${Math.round(cents)}`

export function PitchDisplay({ pitch }: { pitch: MusicalPitch | null }) {
  const cents = pitch ? Math.max(-50, Math.min(50, pitch.cents)) : 0
  return (
    <section className="pitch-card panel" aria-live="polite">
      <p className="eyebrow">Nota atual</p>
      <div className={`pitch-note ${pitch ? '' : 'pitch-empty'}`}>{pitch?.note ?? '—'}</div>
      <div className="pitch-details">
        <span>{pitch ? `${pitch.frequency.toFixed(1)} Hz` : 'Aguardando uma nota'}</span>
        <span className={pitch && Math.abs(pitch.cents) <= 8 ? 'in-tune' : ''}>
          {pitch ? `${formatCents(pitch.cents)} cents` : '— cents'}
        </span>
      </div>
      <div className="tuner" aria-label={pitch ? `${formatCents(pitch.cents)} cents` : 'Sem afinação detectada'}>
        <div className="tuner-scale"><span>−50</span><span>0</span><span>+50</span></div>
        <div className="tuner-track">
          <div className="tuner-zone" />
          <div className="tuner-center" />
          <div className={`tuner-needle ${pitch && Math.abs(pitch.cents) <= 8 ? 'needle-tuned' : ''}`} style={{ left: `${cents + 50}%` }} />
        </div>
      </div>
      <div className="confidence-line">
        <span>Estabilidade da nota</span>
        <strong>{pitch ? `${Math.round(pitch.confidence * 100)}%` : '0%'}</strong>
      </div>
      <div className="meter"><i style={{ width: `${pitch ? pitch.confidence * 100 : 0}%` }} /></div>
    </section>
  )
}
