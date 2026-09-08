import { useEffect, useMemo, useRef, useState } from 'react'
import { decodeAudioFile } from '../audio/audioFileDecoder'
import { HarmonicMicrophoneCapture, type HarmonicCaptureUpdate } from '../audio/harmonicMicrophoneCapture'
import { HarmonicChordSheet, HarmonicTimeline, HarmonicWaveform } from '../components/HarmonicTimeline'
import { DeterministicChordRecognitionEngine } from '../music/harmonic/deterministicChordEngine'
import { HARMONIC_SAMPLE_RATE } from '../music/harmonic/harmonicSampleRate'
import { correctHarmonicKey, deleteChord, mergeChordWithNext, reconcileSections, renameSection, replaceChord, retainChordSelection, splitChord, transposeEvents, transposeHarmonicKey } from '../music/harmonic/editing'
import type { ChordEvent, HarmonicAnalysisResult, HarmonicAnalysisUpdate, PolyphonicKeyEstimate } from '../types/harmonicAnalysis'
import { downloadJson } from '../utils/download'

type Status = 'idle' | 'starting' | 'recording' | 'decoding' | 'analyzing'
const NOTES = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B']
const EMPTY_KEY: PolyphonicKeyEstimate = { status: 'insufficient', primary: null, alternatives: [], ambiguityLabel: null }

function formatTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(Math.round(milliseconds) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function keyLabel(key: PolyphonicKeyEstimate | null | undefined): string {
  if (!key || key.status === 'insufficient') return 'Ainda analisando…'
  return key.status === 'ambiguous' ? key.ambiguityLabel ?? key.primary?.label ?? 'Tom ambíguo' : key.primary?.label ?? 'Ainda analisando…'
}

export function DecipherPage() {
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState('Aguardando áudio')
  const [sourceName, setSourceName] = useState('Nenhuma música analisada')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [result, setResult] = useState<HarmonicAnalysisResult | null>(null)
  const [analysisUpdate, setAnalysisUpdate] = useState<HarmonicAnalysisUpdate | null>(null)
  const [events, setEvents] = useState<ChordEvent[]>([])
  const [sections, setSections] = useState<HarmonicAnalysisResult['sections']>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [chordInput, setChordInput] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [sectionInput, setSectionInput] = useState('')
  const [editedKey, setEditedKey] = useState<PolyphonicKeyEstimate>(EMPTY_KEY)
  const [keyTonic, setKeyTonic] = useState('C')
  const [keyMode, setKeyMode] = useState<'major' | 'minor'>('major')
  const [keyCorrected, setKeyCorrected] = useState(false)
  const [transposition, setTransposition] = useState(0)
  const [showSheet, setShowSheet] = useState(false)
  const [live, setLive] = useState<HarmonicCaptureUpdate | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const captureRef = useRef<HarmonicMicrophoneCapture | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const runRef = useRef(0)
  const engine = useMemo(() => new DeterministicChordRecognitionEngine(), [])
  const selected = events.find((event) => event.id === selectedId) ?? null

  useEffect(() => () => {
    runRef.current += 1
    abortRef.current?.abort()
    const capture = captureRef.current
    captureRef.current = null
    void capture?.cancel().catch((reason: unknown) => console.error('Falha ao encerrar o microfone', reason))
  }, [])

  const clearAnalysis = () => {
    setResult(null); setEvents([]); setSections([]); setLive(null); setAnalysisUpdate(null)
    setSelectedId(null); setChordInput(''); setSectionId(''); setSectionInput('')
    setEditedKey(EMPTY_KEY); setKeyCorrected(false); setTransposition(0); setShowSheet(false); setProgress(0); setError(null)
  }

  const beginRun = () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const run = ++runRef.current
    clearAnalysis()
    return { run, signal: controller.signal }
  }

  const analyze = async (samples: Float32Array, sampleRate: number, name: string, run: number, signal: AbortSignal) => {
    if (run !== runRef.current || signal.aborted) return
    if (samples.length < sampleRate) throw new Error('Áudio curto demais. Forneça ao menos um segundo de música.')
    setStatus('analyzing'); setProgress(0); setSourceName(name); setPhase('Pré-processamento')
    const final = await engine.analyze(samples, sampleRate, name, (update) => {
      if (run !== runRef.current || signal.aborted) return
      setProgress(update.progress)
      setAnalysisUpdate((prior) => ({
        ...update,
        key: update.key ?? prior?.key ?? null,
        chordEvents: update.chordEvents ?? prior?.chordEvents,
        elapsedMs: update.elapsedMs ?? prior?.elapsedMs,
        totalMs: update.totalMs ?? prior?.totalMs,
      }))
      setPhase({ preprocessing: 'Pré-processamento', features: 'Decifrando a harmonia', smoothing: 'Consolidando acordes', structure: 'Estimando pulso e estrutura', complete: 'Análise concluída' }[update.phase])
    }, signal)
    if (run !== runRef.current || signal.aborted) return
    setResult(final); setEvents(final.chordEvents); setSections(final.sections); setEditedKey(final.key); setProgress(1)
    setKeyTonic(final.key.primary?.tonic ?? 'C'); setKeyMode(final.key.primary?.mode ?? 'major')
    setSelectedId(final.chordEvents[0]?.id ?? null); setChordInput(final.chordEvents[0]?.chord ?? '')
    setSectionId(final.sections[0]?.id ?? ''); setSectionInput(final.sections[0]?.name ?? '')
    setLive(null); setPendingFile(null); setStatus('idle'); setPhase('Análise concluída')
  }

  const chooseFile = (file: File) => {
    clearAnalysis(); setPendingFile(file); setSourceName(file.name); setPhase('Arquivo pronto para analisar')
  }

  const analyzeFile = async () => {
    if (!pendingFile) return
    const file = pendingFile
    const { run, signal } = beginRun()
    setStatus('decoding'); setPhase('Decodificando arquivo'); setSourceName(file.name)
    try {
      const decoded = await decodeAudioFile(file, { sampleRate: HARMONIC_SAMPLE_RATE })
      await analyze(decoded.samples, decoded.sampleRate, file.name, run, signal)
    } catch (reason) {
      if (run !== runRef.current || signal.aborted) return
      setStatus('idle'); setPhase('Análise interrompida'); setError(reason instanceof Error ? reason.message : 'Falha ao analisar o arquivo.')
    }
  }

  const startMicrophone = async () => {
    const { run } = beginRun()
    setPendingFile(null); setStatus('starting'); setPhase('Carregando AudioWorklet'); setSourceName('Microfone')
    const capture = new HarmonicMicrophoneCapture((update) => {
      if (run === runRef.current && captureRef.current === capture) setLive(update)
    }, (reason) => {
      if (run !== runRef.current) return
      captureRef.current = null; setStatus('idle'); setPhase('Captura interrompida'); setError(reason instanceof Error ? reason.message : String(reason))
    }, () => {
      if (run === runRef.current && captureRef.current === capture) void stopMicrophone()
    })
    captureRef.current = capture
    try {
      await capture.start()
      if (run !== runRef.current || captureRef.current !== capture) { await capture.cancel(); return }
      setStatus('recording'); setPhase('Decifrando pelo microfone')
    } catch (reason) {
      if (run !== runRef.current) return
      captureRef.current = null; setStatus('idle'); setPhase('Microfone indisponível'); setError(reason instanceof Error ? reason.message : 'Falha ao iniciar o microfone.')
    }
  }

  const stopMicrophone = async () => {
    const capture = captureRef.current
    if (!capture) return
    const run = runRef.current, signal = abortRef.current!.signal
    captureRef.current = null; setStatus('analyzing'); setPhase('Finalizando captura')
    try {
      const recording = await capture.stop()
      await analyze(recording.samples, recording.sampleRate, `Microfone · ${new Date().toLocaleTimeString('pt-BR')}`, run, signal)
    } catch (reason) {
      if (run !== runRef.current || signal.aborted) return
      setStatus('idle'); setPhase('Captura interrompida'); setError(reason instanceof Error ? reason.message : 'Falha ao finalizar a captura.')
    }
  }

  const cancel = () => {
    runRef.current += 1; abortRef.current?.abort()
    const capture = captureRef.current
    captureRef.current = null
    void capture?.cancel().catch((reason: unknown) => console.error('Falha ao cancelar captura', reason))
    clearAnalysis(); setStatus('idle'); setPhase('Análise cancelada')
  }

  const updateEvents = (next: ChordEvent[]) => {
    const nextSelected = retainChordSelection(selected, next)
    const nextSections = reconcileSections(sections, next)
    const nextSection = nextSections.find((section) => section.id === sectionId) ?? nextSections[0]
    setEvents(next); setSections(nextSections); setSelectedId(nextSelected?.id ?? null); setChordInput(nextSelected?.chord ?? '')
    setSectionId(nextSection?.id ?? ''); setSectionInput(nextSection?.name ?? '')
  }
  const selectEvent = (event: ChordEvent) => {
    setSelectedId(event.id); setChordInput(event.chord)
    const index = events.indexOf(event)
    const section = sections.find((item) => item.startEventIndex <= index && item.endEventIndex >= index)
    if (section) { setSectionId(section.id); setSectionInput(section.name) }
  }
  const applyChord = () => {
    if (!selected) return
    try { updateEvents(replaceChord(events, selected.id, chordInput.trim())); setError(null) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Símbolo de acorde inválido.') }
  }
  const transpose = (semitones: number) => {
    const key = transposeHarmonicKey(editedKey, semitones)
    updateEvents(transposeEvents(events, semitones, key.primary?.tonic ?? 'C'))
    setEditedKey(key); setKeyTonic(key.primary?.tonic ?? keyTonic); setTransposition(transposition + semitones)
  }
  const busy = status !== 'idle'
  const workingEvents = status === 'recording' ? live?.chordEvents ?? [] : analysisUpdate?.chordEvents ?? live?.chordEvents ?? []
  const displayEvents = result ? events : workingEvents
  const currentEvent = result ? selected : workingEvents.at(-1)
  const currentIndex = currentEvent ? displayEvents.findIndex((event) => event.id === currentEvent.id) : -1
  const previousEvent = currentIndex > 0 ? displayEvents[currentIndex - 1] : null
  const displayKey = result ? editedKey : status === 'recording' ? live?.key : analysisUpdate?.key ?? live?.key
  const beat = result?.beat ?? live?.beat
  const elapsedMs = status === 'recording' ? live?.elapsedMs ?? 0 : analysisUpdate?.elapsedMs ?? 0
  const totalMs = analysisUpdate?.totalMs ?? result?.durationMs

  return <main className="decipher-page">
    <section className="decipher-hero">
      <div><span className="phase-badge">Análise harmônica polifônica · local</span><h1>Decifrar<br /><em>uma música.</em></h1><p>Carregue um arquivo ou deixe o microfone ouvir a música. Receba tonalidade provável, acordes e uma cifra harmônica editável.</p></div>
      <div className="decipher-input panel">
        <input ref={inputRef} hidden type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/aac,.wav,.mp3,.m4a,.aac" onChange={(event) => { const file = event.target.files?.[0]; if (file) chooseFile(file); event.target.value = '' }} />
        <button className="microphone-button" disabled={busy} onClick={() => inputRef.current?.click()}>Carregar áudio</button>
        {pendingFile && <button className="microphone-button" disabled={busy} onClick={() => void analyzeFile()}>Analisar arquivo</button>}
        {status === 'recording' ? <button className="button-danger wide-button" onClick={() => void stopMicrophone()}>Parar e analisar</button> : <button className="button-secondary wide-button" disabled={busy} onClick={() => void startMicrophone()}>Iniciar microfone</button>}
        <div className="capture-state" role="status"><span className={status === 'recording' ? 'capture-live' : ''}>{phase}</span><small>{sourceName}</small></div>
        {busy && <><progress className="analysis-progress" aria-label="Progresso da análise" max={1} value={status === 'analyzing' ? progress : undefined} /><div className="analysis-time"><span>{formatTime(elapsedMs)}{totalMs ? ` / ${formatTime(totalMs)}` : ''}</span><span>{status === 'analyzing' ? `${Math.round(progress * 100)}%` : status === 'recording' ? 'escutando' : ''}</span></div><button className="button-quiet" onClick={cancel}>Cancelar</button></>}
        <p className="privacy-line"><span>●</span> Áudio processado no dispositivo</p>
        <small className="format-note">WAV e MP3. M4A/AAC conforme suporte do navegador.<br />Arquivos até 50 MB e 5 minutos. Microfone até 5 minutos.</small>
        {error && <p className="error-message" role="alert">{error}</p>}
      </div>
    </section>

    {(result || busy) && <section className="decipher-now">
      <article className="panel"><span>Acorde anterior</span><strong>{previousEvent?.chord ?? '—'}</strong></article>
      <article className="panel current"><span>Acorde consolidado</span><strong>{currentEvent?.chord ?? '…'}</strong><small>{currentEvent ? `${Math.round(currentEvent.confidence * 100)}% de confiança${currentEvent.needsReview ? ' · revisar' : ''}` : 'Aguardando evidência estável'}</small></article>
      <article className="panel"><span>{keyCorrected && result ? 'Tom corrigido' : 'Tom provável'}</span><strong>{keyLabel(displayKey)}</strong><small>{displayKey?.status === 'ambiguous' ? 'Tonalidades próximas · ainda analisando' : !keyCorrected && displayKey?.primary ? `${Math.round(displayKey.primary.confidence * 100)}% de confiança indicativa` : keyCorrected ? 'Definido por você' : ''}</small><small>{beat?.bpm ? `${beat.bpm} BPM estimados · ${Math.round(beat.confidence * 100)}%` : 'Pulso ainda incerto'}{beat?.timeSignature && beat.timeSignature !== 'unknown' ? ` · ${beat.timeSignature} provável` : ' · compasso incerto'}</small></article>
    </section>}

    {!result && busy && <section className="panel progressive-harmony"><p className="eyebrow">Histórico harmônico · consolidação progressiva</p><div className="progressive-events">{workingEvents.length ? workingEvents.slice(-16).map((event) => <span className={event.needsReview ? 'needs-review' : ''} key={event.id}><strong>{event.chord}</strong><small>{formatTime(event.startMs)}–{formatTime(event.endMs)}</small></span>) : <p>Acordes aparecerão após acumular áudio suficiente.</p>}</div><p className="reliability-note">As estimativas podem ser revistas conforme novos trechos são ouvidos.</p></section>}

    {result && <>
      <section className="panel decipher-overview">
        <div className="section-heading"><div><p className="eyebrow">Mapa harmônico editável</p><h2>{sourceName}</h2></div><span>{formatTime(result.durationMs)} · {events.length} eventos</span></div>
        <HarmonicWaveform values={result.waveform} />
        <HarmonicTimeline events={events} sections={sections} onSelect={selectEvent} selectedId={selectedId} />
        <button className="microphone-button sheet-toggle" aria-expanded={showSheet} aria-controls="harmonic-chord-sheet" onClick={() => setShowSheet(!showSheet)}>{showSheet ? 'Ocultar cifra' : 'VER CIFRA'}</button>
        {showSheet && <div id="harmonic-chord-sheet"><HarmonicChordSheet events={events} sections={sections} beat={result.beat} keyLabel={keyLabel(editedKey)} /></div>}
      </section>
      <section className="decipher-workspace">
        <article className="panel chord-editor">
          <p className="eyebrow">Correção humana</p><h2>{selected ? `Editar ${selected.chord}` : 'Selecione um acorde'}</h2>
          <label>Símbolo do acorde<input value={chordInput} disabled={!selected} onChange={(event) => setChordInput(event.target.value)} /></label>
          <div className="editor-actions">
            <button className="button-secondary" disabled={!selected} onClick={applyChord}>Aplicar acorde</button>
            <button className="button-quiet" disabled={!selected || selected.durationMs < 300} onClick={() => selected && updateEvents(splitChord(events, selected.id))}>Dividir</button>
            <button className="button-quiet" disabled={!selected || selected.id === events.at(-1)?.id} onClick={() => selected && updateEvents(mergeChordWithNext(events, selected.id))}>Unir ao próximo</button>
            <button className="button-danger" disabled={!selected} onClick={() => selected && updateEvents(deleteChord(events, selected.id))}>Excluir</button>
          </div>
          <div className="key-correction"><label>Tônica<select value={keyTonic} onChange={(event) => setKeyTonic(event.target.value)}>{NOTES.map((note) => <option key={note}>{note}</option>)}</select></label><label>Modo<select value={keyMode} onChange={(event) => setKeyMode(event.target.value as 'major' | 'minor')}><option value="major">Maior</option><option value="minor">Menor</option></select></label></div>
          <button className="button-quiet" onClick={() => { setEditedKey(correctHarmonicKey(editedKey, keyTonic, keyMode)); setKeyCorrected(true) }}>Corrigir tonalidade</button>
          <p className="reliability-note">Corrigir o tom altera a identificação. Use transposição para mudar também todos os acordes.</p>
          <div className="transpose-actions"><span>Transpor cifra · {transposition > 0 ? '+' : ''}{transposition} semitons</span><button aria-label="Transpor um semitom abaixo" onClick={() => transpose(-1)}>−1</button><button aria-label="Transpor um semitom acima" onClick={() => transpose(1)}>+1</button></div>
          <label>Seção<select value={sectionId} disabled={!sections.length} onChange={(event) => { const section = sections.find((item) => item.id === event.target.value); if (section) { setSectionId(section.id); setSectionInput(section.name) } }}>{sections.map((section) => <option key={section.id} value={section.id}>{section.name} · {formatTime(section.startMs)}</option>)}</select></label>
          <label>Nome da seção<input value={sectionInput} disabled={!sectionId} onChange={(event) => setSectionInput(event.target.value)} /></label>
          <button className="button-quiet rename-section" disabled={!sectionId || !sectionInput.trim()} onClick={() => { setSections(renameSection(sections, sectionId, sectionInput)); setSectionInput(sectionInput.trim()) }}>Renomear seção</button>
        </article>
        <article className="panel analysis-evidence">
          <p className="eyebrow">Evidências e desempenho</p>
          <div className="result-metrics"><div><span>Engine</span><strong>{result.engine}</strong></div><div><span>Frames</span><strong>{result.metrics.framesProcessed}</strong></div><div><span>P95 / frame</span><strong>{result.metrics.p95FrameProcessingMs.toFixed(2)} ms</strong></div><div><span>Tempo real</span><strong>{result.metrics.realTimeFactor.toFixed(3)}×</strong></div></div>
          {selected && <><h3>Candidatos originais do áudio</h3><ol className="harmonic-candidates">{result.frames.find((frame) => frame.timestampMs >= selected.startMs)?.candidates.slice(0, 5).map((candidate) => <li key={candidate.chord}><strong>{candidate.chord}</strong><span>{Math.round(candidate.confidence * 100)}%</span></li>)}</ol></>}
          <p className="reliability-note">A confiança é um indicador heurístico, não uma probabilidade calibrada. “Revisar” indica pouca evidência ou duração curta. Seções representam similaridade harmônica e podem ser renomeadas.</p>
          <button className="button-quiet" onClick={() => downloadJson('cifrai-harmonic-analysis.json', { ...result, key: editedKey, originalKey: result.key, chordEvents: events, sections, edits: { keyCorrected, transpositionSemitones: transposition } })}>Exportar JSON</button>
        </article>
      </section>
    </>}
  </main>
}
