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
  const [sessionError, setSessionError] = useState<string | null>(null)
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
    if (recognition.locked?.performanceKey && recognition.locked.transpositionConfidence >= .65 && keyDetectionTimeRef.current === null && sessionStartedRef.current !== null) {
      keyDetectionTimeRef.current = performance.now() - sessionStartedRef.current
    }
  }, [active, recognition.locked, recognition.processingTimeMs, rollingQuery.events.length])

  const start = async () => {
    recognizer.reset()
    analysis.reset()
    setSessionError(null)
    sessionIdRef.current = crypto.randomUUID()
    sessionStartedRef.current = performance.now()
    sessionStartedAtRef.current = new Date().toISOString()
    recognitionTimeRef.current = null
    keyDetectionTimeRef.current = null
    matcherLatenciesRef.current = []
    setActive(true)
    setActive(await analysis.start('CHURCH_VOCAL'))
  }
  const stop = async () => {
    await analysis.stop()
    setActive(false)
    if (sessionIdRef.current && sessionStartedAtRef.current) {
      try { await saveExperimentalSession({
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
      }); sessionIdRef.current = null }
      catch { setSessionError('A sessão terminou, mas suas métricas não puderam ser salvas neste dispositivo.') }
    }
  }
  const recognized = recognition.locked
  const possible = recognition.status === 'possible' ? recognition.candidates[0] : null
  const displayedSong = recognized ?? possible
  const performanceKey = appConfig.features.transpositionKey && recognized && recognized.transpositionConfidence >= .65 ? recognized.performanceKey : null
  const openSheet = async () => {
    if (!recognized || !performanceKey) return
    const destination = `/live?song=${encodeURIComponent(recognized.songId)}&version=${encodeURIComponent(recognized.versionId)}&transpose=${encodeURIComponent(recognized.transposition)}`
    if (active) await stop()
    onNavigate(destination)
  }

  return (
    <main>
      <section className="listen-hero">
        <div>
          <span className="phase-badge">Ouvir cantor · análise local</span>
          <h1>Ouvir a voz.<br /><em>Encontrar a cifra.</em></h1>
          <p>Cante um trecho de uma música da sua biblioteca. O app busca a melodia e estima o tom executado quando há evidência suficiente. O áudio permanece no dispositivo.</p>
        </div>
        <div className="panel listen-control">
          <div className="capture-status" role="status"><span className={`status-dot ${active && analysis.status === 'listening' ? 'status-listening' : ''}`} />{active ? 'OUVINDO…' : 'Microfone desligado'}</div>
          {active
            ? <button className="button-danger wide-button" onClick={() => void stop()}>PARAR</button>
            : <button className="primary-listen" disabled={analysis.status === 'requesting'} onClick={() => void start()}>OUVIR</button>}
          <small>{library.songs.length} música(s) na biblioteca deste dispositivo</small>
          {analysis.error && <p className="error-message" role="alert">{analysis.error}</p>}
          {sessionError && <p className="error-message" role="alert">{sessionError}</p>}
        </div>
      </section>

      <section className={`panel recognition-stage recognition-${recognition.status}`}>
        <div>
          <p className="eyebrow">Estado</p>
          <h2>{statusCopy(recognition.status)}</h2>
          {!library.songs.length && <p>Adicione uma música à biblioteca para reconhecer o canto e abrir sua cifra.</p>}
          {recognition.status === 'unknown' && <button className="button-secondary" onClick={() => onNavigate('/admin/library')}>Cadastrar esta música</button>}
        </div>
        {displayedSong && (
          <div className="recognized-song">
            <span>{recognized ? 'Música reconhecida' : 'Possível música'}{displayedSong.artist ? ` · ${displayedSong.artist}` : ''}</span>
            <strong>{displayedSong.title}</strong>
            <p>Confiança indicativa: {score(displayedSong.matchScore)}%</p>
            {performanceKey ? <><p>Tom executado: <strong>{performanceKey}</strong> · confiança {score(recognized!.transpositionConfidence)}%</p><button className="primary-cta" onClick={() => void openSheet()}>ABRIR CIFRA</button></> : <p>{recognized ? 'Música localizada. Continue cantando para confirmar o tom executado.' : 'Continue cantando para confirmar a música e o tom.'}</p>}
            <small className="reliability-note">Confiança heurística; não é uma probabilidade calibrada de acerto.</small>
          </div>
        )}
      </section>

      <section className="panel tonal-center-panel"><p>Voz com banda, reverberação ou outras vozes pode permanecer incerta. O perfil atual ainda precisa ser medido em gravações reais de igreja.</p><button className="button-quiet" onClick={() => onNavigate('/lab')}>Abrir laboratório de áudio</button></section>
    </main>
  )
}
