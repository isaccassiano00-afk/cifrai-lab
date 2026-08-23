import type { KeyEstimate } from '../types/music'

export function KeyPanel({ estimate }: { estimate: KeyEstimate }) {
  const primary = estimate.primary
  return (
    <section className="panel key-panel">
      <p className="eyebrow">Centro tonal provável</p>
      {estimate.status === 'insufficient' || !primary ? (
        <div className="key-waiting">
          <strong>Analisando…</strong>
          <span>Cante pelo menos três notas por alguns segundos.</span>
        </div>
      ) : (
        <>
          {estimate.status === 'ambiguous' && <span className="ambiguity-tag">Evidência ambígua</span>}
          <h2 className="key-name">{estimate.ambiguityLabel ?? primary.label}</h2>
          <div className="confidence-line"><span>Confiança relativa</span><strong>{Math.round(primary.confidence * 100)}%</strong></div>
          <div className="meter key-meter"><i style={{ width: `${primary.confidence * 100}%` }} /></div>
          <div className="alternatives">
            <span>Alternativas</span>
            {estimate.alternatives.slice(0, 2).map((candidate) => (
              <div key={`${candidate.tonic}-${candidate.mode}`}><strong>{candidate.label}</strong><span>{Math.round(candidate.confidence * 100)}%</span></div>
            ))}
          </div>
          <p className="evidence">{(estimate.evidenceMs / 1000).toFixed(1)} s de evidência · {estimate.noteCount} notas</p>
        </>
      )}
    </section>
  )
}
