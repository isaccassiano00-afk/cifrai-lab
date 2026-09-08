import { useEffect, useMemo, useRef, useState } from 'react'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { LivePositionTracker } from '../live/positionTracker'
import { normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { transposeChord, transposeKeyName } from '../music/harmony/chordParser'
import { appConfig } from '../config/appConfig'
import { saveExperimentalSession } from '../storage/songStore'

function statusLabel(status: ReturnType<LivePositionTracker['update']>['status']): string {
  if (status === 'synced') return 'Sincronizado'
  if (status === 'paused') return 'Pausa detectada'
  if (status === 'uncertain') return 'Posição incerta'
  if (status === 'lost') return 'Sincronização perdida · procurando…'
  return 'Procurando posição…'
}

export function LivePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const library = useSongLibrary()
  const analysis = useAudioAnalysis()
  const stopAnalysis = analysis.stop
  const [active, setActive] = useState(false)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const [manualRevision, setManualRevision] = useState(0)
  const sessionIdRef = useRef<string | null>(null)
  const sessionStartedAtRef = useRef<string | null>(null)
  const liveLatenciesRef = useRef<number[]>([])
  const params = new URLSearchParams(window.location.search)
  const songId = params.get('song')
  const versionId = params.get('version')
  const suppliedTranspose = params.get('transpose')
  const parsedTranspose = suppliedTranspose && /^[+-]?\d+$/.test(suppliedTranspose) ? Number(suppliedTranspose) : 0
  const hasHandoff = suppliedTranspose !== null && /^[+-]?\d+$/.test(suppliedTranspose) && Number.isSafeInteger(parsedTranspose) && Math.abs(parsedTranspose) <= 127
  const initialTranspose = hasHandoff ? parsedTranspose : 0
  const song = (songId ? library.songs.find((item) => item.id === songId) : library.songs[0]) ?? null
  const version = (versionId ? song?.versions.find((item) => item.id === versionId) : song?.versions[0]) ?? null
  const tracker = useMemo(() => song && version ? new LivePositionTracker(song, version) : null, [song, version])
  const query = useMemo(() => normalizeMelodyEvents(analysis.recentNotes.slice(-28)), [analysis.recentNotes])
  const live = useMemo(() => {
    void manualRevision
    return tracker?.update(query) ?? null
  }, [tracker, query, manualRevision])
  const sourceIdentity = `${song?.id ?? songId ?? ''}:${version?.id ?? versionId ?? ''}:${initialTranspose}`
  const [retainedKey, setRetainedKey] = useState({ sourceIdentity, semitones: initialTranspose, aligned: false })
  const hasCurrentAlignment = live?.status === 'synced' && live.confidence >= .7
  const confirmedTranspose = hasCurrentAlignment ? live.transposition : retainedKey.sourceIdentity === sourceIdentity ? retainedKey.semitones : initialTranspose
  // Update only when the derived identity/key changes. Searching, pauses and
  // temporary alignment loss must not reset a handed-off or confirmed key.
  if (retainedKey.sourceIdentity !== sourceIdentity || (hasCurrentAlignment && (retainedKey.semitones !== confirmedTranspose || !retainedKey.aligned))) {
    setRetainedKey({ sourceIdentity, semitones: confirmedTranspose, aligned: Boolean(hasCurrentAlignment) })
  }
  useEffect(() => () => { void stopAnalysis() }, [stopAnalysis])
  useEffect(() => {
    if (active && live) liveLatenciesRef.current.push(live.processingTimeMs)
  }, [active, live])

  if (!appConfig.features.liveTracking) return <main><section className="panel empty-library"><h1>Live<br /><em>desativado.</em></h1><p>A feature flag VITE_FEATURE_LIVE_TRACKING está desligada; as demais áreas continuam disponíveis.</p></section></main>

  if (!song || !version || !live || !tracker) return (
    <main><section className="panel empty-library"><h1>Live<br /><em>sem referência.</em></h1><p>Cadastre uma música estruturada e validada antes de abrir o acompanhamento.</p><button className="button-secondary" onClick={() => onNavigate('/admin/library')}>Cadastrar música</button></section></main>
  )

  const transposition = appConfig.features.transpositionKey ? confirmedTranspose : 0
  const performanceKey = transposeKeyName(version.canonicalKey, transposition)
  const currentChord = live.currentChord ? transposeChord(live.currentChord.chord, transposition, performanceKey) : '—'
  const nextChord = live.nextChord ? transposeChord(live.nextChord.chord, transposition, performanceKey) : '—'
  const activeTracker = tracker
  const start = async () => {
    analysis.reset()
    activeTracker.reset(false)
    setSessionError(null)
    sessionIdRef.current = crypto.randomUUID()
    sessionStartedAtRef.current = new Date().toISOString()
    liveLatenciesRef.current = []
    setActive(true)
    setActive(await analysis.start('CHURCH_VOCAL'))
  }
  const stop = async () => {
    await analysis.stop()
    setActive(false)
    if (sessionIdRef.current && sessionStartedAtRef.current) {
      try { await saveExperimentalSession({
        id: sessionIdRef.current,
        songId: song.id,
        versionId: version.id,
        startedAt: sessionStartedAtRef.current,
        endedAt: new Date().toISOString(),
        recognitionTimeMs: null,
        keyDetectionTimeMs: null,
        songMatchScore: null,
        transpositionConfidence: live.confidence,
        liveMeanError: null,
        resyncCount: live.resyncCount,
        matcherLatencyMs: [],
        livePositionLatencyMs: [...liveLatenciesRef.current],
      }); sessionIdRef.current = null }
      catch { setSessionError('O Live terminou, mas suas métricas não puderam ser salvas neste dispositivo.') }
    }
  }
  const control = (action: 'previous' | 'resync' | 'next') => {
    if (action === 'previous') activeTracker.previousChord()
    if (action === 'resync') activeTracker.reset()
    if (action === 'next') activeTracker.nextChord()
    setManualRevision((value) => value + 1)
  }

  return (
    <main className="live-page">
      <section className="live-header">
        <div><p className="eyebrow">{song.artist ?? 'Sem artista'} · {version.versionName}</p><h1>{song.title}</h1><span className={`sync-state sync-${live.status}`}>{statusLabel(live.status)}</span></div>
        <div className="live-key"><span>TOM DA CIFRA</span><strong>{performanceKey}</strong><small>{appConfig.features.transpositionKey && retainedKey.aligned ? 'Confirmado pelo acompanhamento' : appConfig.features.transpositionKey && hasHandoff ? 'Tom recebido do reconhecimento' : 'Tom de referência'}</small></div>
      </section>
      <section className="live-chords">
        <div className="current-chord panel"><span>AGORA</span><strong>{currentChord}</strong><small>{live.currentSection?.name ?? 'Seção ainda não localizada'}</small><div className="musical-progress" aria-label="Progresso musical no acorde"><i style={{ width: `${live.progressWithinChord * 100}%` }} /></div></div>
        <div className="next-chord panel"><span>PRÓXIMO</span><strong>{nextChord}</strong><small>{live.nextChord ? `evento ${live.nextChord.startEventIndex + 1}` : 'fim da timeline'}</small></div>
      </section>
      <section className="live-controls panel">
        <button onClick={() => control('previous')}>←<span>Anterior</span></button>
        <button className="resync-button" onClick={() => control('resync')}>RESYNC<span>Procurar posição</span></button>
        <button onClick={() => control('next')}>→<span>Próximo</span></button>
      </section>
      <div className="live-listen-action">{active ? <button className="button-danger" onClick={() => void stop()}>Parar microfone</button> : <button className="primary-cta" disabled={analysis.status === 'requesting'} onClick={() => void start()}>INICIAR LIVE</button>}{analysis.error && <p className="error-message" role="alert">{analysis.error}</p>}{sessionError && <p className="error-message" role="alert">{sessionError}</p>}</div>
      <section className="live-details">
        <div className="panel live-score">
          <div className="section-heading"><div><p className="eyebrow">Cifra estruturada</p><h2>Timeline harmônica</h2></div><span>auto-scroll por posição, não relógio</span></div>
          {version.sections.map((section) => <div className="score-section" key={section.id}><h3>{section.name}</h3><div>{version.harmony.filter((event) => event.startEventIndex >= section.startEventIndex && event.startEventIndex <= section.endEventIndex).map((event) => <span className={live.currentChord?.id === event.id ? 'chord-active' : ''} key={event.id}>{transposeChord(event.chord, transposition, performanceKey)}</span>)}</div></div>)}
        </div>
        <details className="panel debug-panel">
          <summary>Live Debug<span>Alinhamento, tempo, recuperação e latência</span></summary>
          <dl className="debug-grid">
            <div><dt>Seção atual</dt><dd>{live.currentSection?.name ?? '—'}</dd></div><div><dt>Evento atual</dt><dd>{live.currentChord?.chord ?? '—'}</dd></div>
            <div><dt>Próximo evento</dt><dd>{live.nextChord?.chord ?? '—'}</dd></div><div><dt>Posição ref.</dt><dd>{live.referenceEventIndex === null ? '—' : live.referenceEventIndex + 1}</dd></div>
            <div><dt>Eventos na janela</dt><dd>{query.events.length}</dd></div><div><dt>Posição performance</dt><dd>{live.performanceEventIndex === null ? '—' : live.performanceEventIndex + 1}</dd></div>
            <div><dt>Tempo factor</dt><dd>{live.tempoFactor.toFixed(2)}×</dd></div><div><dt>Transposição</dt><dd>{transposition} st</dd></div>
            <div><dt>Custo</dt><dd>{live.alignmentCost.toFixed(3)}</dd></div><div><dt>Sync confidence</dt><dd>{Math.round(live.confidence * 100)}%</dd></div>
            <div><dt>Resyncs</dt><dd>{live.resyncCount}</dd></div><div><dt>Última recuperação</dt><dd>{live.lastRecovery ?? '—'}</dd></div>
            <div><dt>Live latency</dt><dd>{live.processingTimeMs.toFixed(3)} ms</dd></div>
          </dl>
        </details>
      </section>
    </main>
  )
}
