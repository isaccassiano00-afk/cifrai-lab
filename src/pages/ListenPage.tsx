import { useEffect, useMemo, useRef, useState } from 'react'
import { appConfig } from '../config/appConfig'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { ProgressiveSongRecognizer } from '../music/matching/songRecognitionEngine'
import { saveExperimentalSession } from '../storage/songStore'

function score(value: number): string { return `${Math.round(value * 100)}` }

function statusCopy(status: ReturnType<ProgressiveSongRecognizer['evaluate']>['status']): string {
  if (status === 'insufficient') return 'Extraindo melodia…'
  if (status === 'searching') return 'Procurando música…'
  if (status === 'possible') return 'Possível correspondência'
  if (status === 'recognized') return 'Música reconhecida'
  return 'Música não reconhecida'
}

export function ListenPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const analysis = useAudioAnalysis()
  const library = useSongLibrary()
  const [recognizer] = useState(() => new ProgressiveSongRecognizer())
  const [active, setActive] = useState(false)
  const sessionIdRef = useRef<string | null>(null)
  const sessionStartedRef = useRef<number | null>(null)
  const sessionStartedAtRef = useRef<string | null>(null)
  const recognitionTimeRef = useRef<number | null>(null)
  const keyDetectionTimeRef = useRef<number | null>(null)
  const matcherLatenciesRef = useRef<number[]>([])
  const stopAnalysis = analysis.stop

  useEffect(() => { recognizer.setLibrary(appConfig.features.songRecognition ? library.songs : []) }, [library.songs, recognizer])
  useEffect(() => () => { void stopAnalysis() }, [stopAnalysis])
  const rollingQuery = useMemo(() => normalizeMelodyEvents(analysis.recentNotes.slice(-32)), [analysis.recentNotes])
  const recognition = useMemo(() => recognizer.evaluate(rollingQuery), [recognizer, rollingQuery])

  useEffect(() => {
    if (!active || rollingQuery.events.length === 0) return
    matcherLatenciesRef.current.push(recognition.processingTimeMs)
    if (recognition.locked && recognitionTimeRef.current === null && sessionStartedRef.current !== null) {
      recognitionTimeRef.current = performance.now() - sessionStartedRef.current
    }
    if (analysis.keyEstimate.primary && keyDetectionTimeRef.current === null && sessionStartedRef.current !== null) {
      keyDetectionTimeRef.current = performance.now() - sessionStartedRef.current
    }
  }, [active, analysis.keyEstimate.primary, recognition.locked, recognition.processingTimeMs, rollingQuery.events.length])

  const start = async () => {
    recognizer.reset()
    analysis.reset()
    sessionIdRef.current = crypto.randomUUID()
    sessionStartedRef.current = performance.now()
    sessionStartedAtRef.current = new Date().toISOString()
    recognitionTimeRef.current = null
    keyDetectionTimeRef.current = null
    matcherLatenciesRef.current = []
    setActive(true)
    setActive(await analysis.start())
  }
  const stop = async () => {
    await analysis.stop()
    setActive(false)
    if (sessionIdRef.current && sessionStartedAtRef.current) {
      await saveExperimentalSession({
        id: sessionIdRef.current,
        songId: recognition.locked?.songId,
        versionId: recognition.locked?.versionId,
        startedAt: sessionStartedAtRef.current,
        endedAt: new Date().toISOString(),
        recognitionTimeMs: recognitionTimeRef.current,
        keyDetectionTimeMs: keyDetectionTimeRef.current,
        songMatchScore: recognition.locked?.matchScore ?? null,
        transpositionConfidence: recognition.locked?.transpositionConfidence ?? null,
        liveMeanError: null,
        resyncCount: 0,
        matcherLatencyMs: [...matcherLatenciesRef.current],
        livePositionLatencyMs: [],
      })
    }
  }
  const recognized = recognition.locked
  const freeKeyLabel = appConfig.features.freeKeyEstimator
    ? analysis.keyEstimate.ambiguityLabel ?? analysis.keyEstimate.primary?.label ?? 'Ainda sem evidência'
    : 'Estimador livre desativado'
  const performanceKey = appConfig.features.transpositionKey ? recognized?.performanceKey : null

  return (
    <main>
      <section className="listen-hero">
        <div>
          <span className="phase-badge">Reconhecimento local</span>
          <h1>O app escuta.<br /><em>A evidência decide.</em></h1>
          <p>O áudio bruto não é armazenado nem enviado. Somente eventos melódicos entram no matching.</p>
        </div>
        <div className="panel listen-control">
          <div className="capture-status"><span className={`status-dot ${active && analysis.status === 'listening' ? 'status-listening' : ''}`} />{active ? 'Ouvindo…' : 'Microfone desligado'}</div>
          {active
            ? <button className="button-danger wide-button" onClick={() => void stop()}>PARAR</button>
            : <button className="primary-listen" disabled={analysis.status === 'requesting'} onClick={() => void start()}>OUVIR</button>}
          <small>{library.songs.length} música(s) · {rollingQuery.events.length} eventos na janela</small>
          {analysis.error && <p className="error-message" role="alert">{analysis.error}</p>}
        </div>
      </section>

      <section className={`panel recognition-stage recognition-${recognition.status}`}>
        <div>
          <p className="eyebrow">Estado</p>
          <h2>{statusCopy(recognition.status)}</h2>
          {!library.songs.length && <p>Nenhuma música estruturada está disponível. Cadastre uma música ou carregue o dataset técnico.</p>}
          {recognition.status === 'unknown' && <button className="button-secondary" onClick={() => onNavigate('/admin/library')}>Cadastrar esta música</button>}
        </div>
        {recognized && (
          <div className="recognized-song">
            <span>{recognized.artist ?? 'Sem artista informado'}</span>
            <strong>{recognized.title}</strong>
            <dl>
              <div><dt>Match score</dt><dd>{score(recognized.matchScore)}</dd></div>
              <div><dt>Tom de referência</dt><dd>{library.songs.find((song) => song.id === recognized.songId)?.canonicalKey ?? '—'}</dd></div>
              <div><dt>Tom executado</dt><dd>{performanceKey ?? 'módulo desativado/incerto'}</dd></div>
              <div><dt>Transposição</dt><dd>{recognized.transposition > 0 ? '+' : ''}{recognized.transposition}</dd></div>
            </dl>
            <button className="primary-cta" onClick={() => onNavigate(`/live?song=${encodeURIComponent(recognized.songId)}&version=${encodeURIComponent(recognized.versionId)}`)}>ABRIR LIVE</button>
          </div>
        )}
      </section>

      <section className="listen-grid">
        <div className="panel candidate-panel">
          <div className="section-heading"><div><p className="eyebrow">Ranking</p><h2>Candidatos</h2></div><span>{recognition.processingTimeMs.toFixed(2)} ms</span></div>
          {!recognition.candidates.length ? <p className="empty-copy">Continue cantando para gerar evidência.</p> : (
            <ol className="candidate-list">
              {recognition.candidates.slice(0, 5).map((candidate) => (
                <li key={candidate.versionId}><div><strong>{candidate.title}</strong><span>alinhamento {score(candidate.alignmentScore)} · fingerprint {score(candidate.fingerprintScore)} · posição {candidate.matchedStartIndex + 1}–{candidate.matchedEndIndex + 1}</span></div><b>{score(candidate.matchScore)}</b></li>
              ))}
            </ol>
          )}
        </div>
        <div className="panel tonal-center-panel">
          <p className="eyebrow">{recognized ? 'Tom por melodia + transposição' : 'Centro tonal provável · auxiliar'}</p>
          <h2>{performanceKey ?? freeKeyLabel}</h2>
          <p>{recognized ? 'Prioridade: alinhamento com a referência conhecida.' : 'Estimativa livre; relativa maior/menor pode permanecer ambígua.'}</p>
          <dl>
            <div><dt>Nota atual</dt><dd>{analysis.currentPitch?.note ?? '—'}</dd></div>
            <div><dt>Histórico melódico</dt><dd>{analysis.recentNotes.slice(-12).map((note) => note.note).join(' · ') || '—'}</dd></div>
          </dl>
          <div className="sequence-notes" title="Sequência MIDI normalizada">{rollingQuery.midi.map((midi) => midi).join(' · ') || '—'}</div>
        </div>
      </section>
    </main>
  )
}
