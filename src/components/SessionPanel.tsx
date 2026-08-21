import type { TestScenario, TestSession } from '../types/music'
import { downloadJson } from '../utils/download'

const SCENARIOS: Array<{ value: TestScenario; label: string }> = [
  { value: 'clean-quiet', label: '1 · Voz limpa em ambiente silencioso' },
  { value: 'close-voice', label: '2 · Voz próxima do celular' },
  { value: 'ambient-noise', label: '3 · Voz com ruído ambiente' },
  { value: 'slightly-out-of-tune', label: '4 · Pessoa levemente desafinada' },
  { value: 'very-out-of-tune', label: '5 · Pessoa bastante desafinada' },
  { value: 'voice-keyboard', label: '6 · Voz + teclado' },
  { value: 'voice-band', label: '7 · Voz + banda' },
  { value: 'church-reverb', label: '8 · Reverberação de igreja' },
  { value: 'tempo-change', label: '9 · Mudança de andamento' },
  { value: 'mid-song-pause', label: '10 · Pausa no meio da música' },
]

interface SessionPanelProps {
  isListening: boolean
  isTesting: boolean
  scenario: TestScenario
  onScenarioChange: (scenario: TestScenario) => void
  onStart: () => void
  onEnd: () => void
  summary: TestSession | null
}

export function SessionPanel(props: SessionPanelProps) {
  const { isListening, isTesting, scenario, onScenarioChange, onStart, onEnd, summary } = props
  return (
    <section className="panel session-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Protocolo de campo</p><h2>Gravação de sessão</h2></div>
        {isTesting && <span className="recording-badge"><i /> Em teste</span>}
      </div>
      <label className="field-label" htmlFor="scenario">Cenário</label>
      <select id="scenario" value={scenario} disabled={isTesting} onChange={(event) => onScenarioChange(event.target.value as TestScenario)}>
        {SCENARIOS.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
      </select>
      <div className="session-actions">
        {!isTesting ? (
          <button className="button-secondary" disabled={!isListening} onClick={onStart}>Iniciar teste</button>
        ) : (
          <button className="button-danger" onClick={onEnd}>Encerrar teste</button>
        )}
        {!isListening && <span>Inicie o microfone primeiro.</span>}
      </div>
      {summary && (
        <div className="session-summary">
          <div><span>Duração</span><strong>{(summary.durationMs / 1000).toFixed(1)} s</strong></div>
          <div><span>Notas</span><strong>{summary.notes.length}</strong></div>
          <div><span>Confiança média</span><strong>{Math.round(summary.averageNoteConfidence * 100)}%</strong></div>
          <div><span>Tonalidade final</span><strong>{summary.finalKey.ambiguityLabel ?? summary.finalKey.primary?.label ?? 'Insuficiente'}</strong></div>
          <button className="button-quiet" onClick={() => downloadJson(`cifrai-teste-${summary.id}.json`, summary)}>Exportar JSON</button>
        </div>
      )}
    </section>
  )
}
