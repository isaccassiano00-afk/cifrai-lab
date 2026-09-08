import { useEffect, useMemo, useState } from 'react'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { VOCAL_CAPTURE_PROFILES } from '../audio/vocalCaptureProfiles'
import { normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { ProgressiveSongRecognizer } from '../music/matching/songRecognitionEngine'
import type { CaptureProcessing, VocalCaptureProfile } from '../types/churchVocal'
import { downloadJson } from '../utils/download'

const value = (number: number | null | undefined, places = 3) => number === null || number === undefined ? 'não medido' : number.toFixed(places)

export function ChurchVocalPanel() {
  const analysis = useAudioAnalysis()
  const library = useSongLibrary()
  const [profile, setProfile] = useState<VocalCaptureProfile>('CHURCH_VOCAL')
  const [processing, setProcessing] = useState<CaptureProcessing>({ ...VOCAL_CAPTURE_PROFILES.CHURCH_VOCAL })
  const [recognizer] = useState(() => new ProgressiveSongRecognizer())
  useEffect(() => { recognizer.setLibrary(library.songs) }, [library.songs, recognizer])
  const stop = analysis.stop
  useEffect(() => () => { void stop() }, [stop])
  const query = useMemo(() => normalizeMelodyEvents(analysis.recentNotes.slice(-32)), [analysis.recentNotes])
  const recognition = useMemo(() => recognizer.evaluate(query), [query, recognizer])
  const signal = analysis.diagnostics.vocalSignal
  const capture = analysis.diagnostics.vocalCapture
  const active = analysis.status === 'listening' || analysis.status === 'requesting'
  const start = async () => { analysis.reset(); recognizer.reset(); await analysis.start(profile, processing) }

  return <section className="panel church-vocal-panel" id="church-lab-panel" role="tabpanel" aria-label="Church Vocal">
    <span className="phase-badge">Canto ao vivo · motor monofônico</span><h1>Church Vocal</h1>
    <p>Validação em igreja: NÃO VALIDADO AINDA. Este painel permite coletar evidência; o nome do perfil não certifica robustez.</p>
    <label>Perfil de captura<select value={profile} disabled={active} onChange={(event) => { const next = event.target.value as VocalCaptureProfile; setProfile(next); setProcessing({ ...VOCAL_CAPTURE_PROFILES[next] }) }}>{Object.keys(VOCAL_CAPTURE_PROFILES).map((name) => <option key={name}>{name}</option>)}</select></label>
    <div className="editor-actions">{(['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const).map((name) => <label key={name}><input type="checkbox" checked={processing[name]} disabled={active} onChange={(event) => setProcessing({ ...processing, [name]: event.target.checked })} />{name}</label>)}</div>
    <p>CHURCH_VOCAL inicia com o controle sem processamento solicitado. Compare um ajuste por vez. O navegador pode não atender às preferências; confira o valor efetivo.</p>
    <button className={active ? 'button-danger' : 'microphone-button'} onClick={() => active ? void analysis.stop() : void start()}>{active ? 'Parar microfone vocal' : 'Iniciar microfone vocal'}</button>
    {analysis.error && <p role="alert" className="error-message">{analysis.error}</p>}
    <h2>MIC SIGNAL</h2>
    <dl className="debug-grid">
      <div><dt>Perfil efetivo solicitado</dt><dd>{capture?.profile ?? '—'}</dd></div>
      <div><dt>Frames do Worklet</dt><dd>{analysis.diagnostics.workletFramesReceived}</dd></div>
      <div><dt>RMS</dt><dd>{value(signal?.rms, 5)}</dd></div><div><dt>Noise floor estimado</dt><dd>{value(signal?.noiseFloorRms, 5)}</dd></div>
      <div><dt>Clipping</dt><dd>{value(signal ? signal.clippingRatio * 100 : null, 1)}%</dd></div>
      <div><dt>VAD (proxy de periodicidade)</dt><dd>{signal?.vad ?? '—'}</dd></div>
      <div><dt>Pitch raw</dt><dd>{value(signal?.rawFrequency, 2)} Hz</dd></div>
      <div><dt>Pitch stabilized</dt><dd>{signal?.stabilizedNote ?? '—'}</dd></div>
      <div><dt>Pitch confidence</dt><dd>{value(signal?.rawConfidence)}</dd></div>
      <div><dt>AudioContext</dt><dd>{analysis.diagnostics.audioContextState}</dd></div>
    </dl>
    <p className="reliability-note">Periodicidade não identifica uma voz: instrumentos, fala tonal e vazamento podem passar. Noise floor é percentil de frames sem pitch confiável, não separação de ruído. Não há dereverberação ou VAD de canto validado.</p>
    <div className="diagnostic-candidate">{(['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const).map((name) => <span key={name}>{name}: solicitado {String(capture?.requested[name] ?? '—')} · efetivo {String(capture?.actual[name] ?? 'não informado')} · suportado {String(capture?.supported[name] ?? 'não informado')}</span>)}</div>
    <h2>MELODY</h2>
    <p>Candidato estabilizado: {signal?.stabilizedNote ?? '—'} · {signal?.accepted ? 'aceito no tracker; ainda exige duração mínima' : `rejeitado/pendente: ${signal?.rejectionReason ?? 'sem frame'}`}</p>
    <p>{analysis.recentNotes.map((note) => `${note.note} (${Math.round(note.durationMs)} ms)`).join(' → ') || 'Nenhum MelodyEvent sustentado.'}</p>
    <p>Rejeitados: {analysis.rejectedMelodyEvents?.slice(-8).map((event) => `${event.note}: ${event.reason}`).join(' · ') || 'nenhum registrado'}</p>
    <h2>MATCHER</h2>
    <p>{query.events.length} eventos disponíveis · estado {recognition.status} · margem {value(recognition.candidates[0]?.margin)} · {value(recognition.processingTimeMs, 2)} ms</p>
    {recognition.candidates.slice(0, 5).map((candidate) => <p key={candidate.versionId}>{candidate.title} · DTW {value(candidate.alignmentScore)} · score {value(candidate.matchScore)} · {candidate.transposition > 0 ? '+' : ''}{candidate.transposition} st</p>)}
    <p>Transposição confirmada: {recognition.locked?.transposition ?? '—'} · Tom executado por alinhamento: {recognition.locked?.performanceKey ?? 'não confirmado'}</p>
    {!library.songs.length && <p>Biblioteca local vazia: reconhecimento não é avaliável. Cadastre referência autorizada antes do teste.</p>}
    <button className="button-quiet" onClick={() => downloadJson('cifrai-church-vocal-diagnostics.json', { validation: 'NOT_VALIDATED_IN_CHURCH', capturedAt: new Date().toISOString(), diagnostics: analysis.diagnostics, notes: analysis.recentNotes, rejected: analysis.rejectedMelodyEvents, recognition })}>Exportar diagnóstico sem áudio</button>
  </section>
}
