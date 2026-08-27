import { useMemo, useRef, useState } from 'react'
import { decodeAudioFile } from '../audio/audioFileDecoder'
import { HarmonicMicrophoneCapture, type HarmonicCaptureUpdate } from '../audio/harmonicMicrophoneCapture'
import { HarmonicTimeline } from '../components/HarmonicTimeline'
import { DeterministicChordRecognitionEngine } from '../music/harmonic/deterministicChordEngine'
import { deleteChord, mergeChordWithNext, renameSection, replaceChord, splitChord, transposeEvents } from '../music/harmonic/editing'
import { detectHarmonicSections } from '../music/harmonic/structureDetector'
import type { ChordEvent, HarmonicAnalysisResult } from '../types/harmonicAnalysis'
import { downloadJson } from '../utils/download'

type Status = 'idle' | 'starting' | 'recording' | 'decoding' | 'analyzing'

function formatTime(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

function Waveform({ values }: { values: number[] }) {
  const path = values.map((value, index) => `${index ? 'L' : 'M'} ${(index / Math.max(1, values.length - 1)) * 1000} ${60 - value * 52}`).join(' ')
  const mirror = values.map((value, index) => `L ${(values.length - 1 - index) / Math.max(1, values.length - 1) * 1000} ${60 + value * 52}`).join(' ')
  return <svg className="decipher-waveform" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-label="Forma de onda"><path d={`${path} ${mirror} Z`} /></svg>
}

export function DecipherPage() {
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState('Aguardando áudio')
  const [sourceName, setSourceName] = useState('Nenhuma música analisada')
  const [result, setResult] = useState<HarmonicAnalysisResult | null>(null)
  const [events, setEvents] = useState<ChordEvent[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [chordInput, setChordInput] = useState('')
  const [live, setLive] = useState<HarmonicCaptureUpdate | null>(null)
  const [previousLiveChord, setPreviousLiveChord] = useState('—')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const captureRef = useRef<HarmonicMicrophoneCapture | null>(null)
  const engine = useMemo(() => new DeterministicChordRecognitionEngine(), [])
  const [sections, setSections] = useState<HarmonicAnalysisResult['sections']>([])
  const selected = events.find((event) => event.id === selectedId) ?? null

  const analyze = async (samples: Float32Array, sampleRate: number, name: string) => {
    if (samples.length < sampleRate) throw new Error('Áudio curto demais. Forneça ao menos um segundo de música.')
    setStatus('analyzing'); setProgress(0); setError(null); setSourceName(name); setPhase('Pré-processamento')
    try {
      const final = await engine.analyze(samples, sampleRate, name, (update) => {
        setProgress(update.progress)
        setPhase({ preprocessing: 'Pré-processamento', features: 'STFT · Chroma · baixo', smoothing: 'Contexto tonal · suavização', structure: 'BPM · estrutura harmônica', complete: 'Análise concluída' }[update.phase])
      })
      setResult(final); setEvents(final.chordEvents); setSections(final.sections); setProgress(1)
      setSelectedId(final.chordEvents[0]?.id ?? null); setChordInput(final.chordEvents[0]?.chord ?? '')
    } finally { setStatus('idle') }
  }

  const chooseFile = async (file: File) => {
    setError(null); setStatus('decoding'); setPhase('Decodificando arquivo'); setSourceName(file.name)
    try {
      const decoded = await decodeAudioFile(file)
      await analyze(decoded.samples, decoded.sampleRate, file.name)
    } catch (reason) { setStatus('idle'); setError(reason instanceof Error ? reason.message : 'Falha ao analisar o arquivo.') }
  }

  const startMicrophone = async () => {
    setError(null); setLive(null); setPreviousLiveChord('—'); setStatus('starting'); setPhase('Carregando AudioWorklet'); setSourceName('Microfone · iniciando captura')
    const capture = new HarmonicMicrophoneCapture((update) => {
      setLive((prior) => {
        if (prior?.currentChord?.chord && prior.currentChord.chord !== update.currentChord?.chord) setPreviousLiveChord(prior.currentChord.chord)
        return update
      })
    })
    captureRef.current = capture
    try { await capture.start(); setStatus('recording'); setPhase('Recebendo frames do microfone') }
    catch (reason) { captureRef.current = null; setStatus('idle'); setError(reason instanceof Error ? reason.message : 'Falha ao iniciar o microfone.') }
  }

  const stopMicrophone = async () => {
    const capture = captureRef.current
    if (!capture) return
    captureRef.current = null; setPhase('Finalizando captura')
    try {
      const recording = await capture.stop()
      await analyze(recording.samples, recording.sampleRate, `Microfone · ${new Date().toLocaleTimeString('pt-BR')}`)
    } catch (reason) { setStatus('idle'); setError(reason instanceof Error ? reason.message : 'Falha ao finalizar a captura.') }
  }

  const updateEvents = (next: ChordEvent[]) => { setEvents(next); setSections(detectHarmonicSections(next)); setSelectedId(next.find((event) => event.id === selectedId)?.id ?? next[0]?.id ?? null) }
  const selectEvent = (event: ChordEvent) => { setSelectedId(event.id); setChordInput(event.chord) }
  const applyChord = () => {
    if (!selected) return
    try { updateEvents(replaceChord(events, selected.id, chordInput.trim())); setError(null) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Símbolo de acorde inválido.') }
  }
  const busy = status !== 'idle'
  const currentResultChord = selected?.chord ?? result?.chordEvents.at(-1)?.chord ?? '—'

  return (
    <main className="decipher-page">
      <section className="decipher-hero">
        <div><span className="phase-badge">Análise harmônica polifônica · local</span><h1>Decifrar<br /><em>uma música.</em></h1><p>Envie um arquivo ou deixe o microfone ouvir a música. O motor estima tonalidade, pulso, acordes e repetição estrutural sem enviar o áudio.</p></div>
        <div className="decipher-input panel">
          <input ref={inputRef} hidden type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/aac,.wav,.mp3,.m4a,.aac" onChange={(event) => { const file = event.target.files?.[0]; if (file) void chooseFile(file); event.target.value = '' }} />
          <button className="microphone-button" disabled={busy} onClick={() => inputRef.current?.click()}>Selecionar arquivo de áudio</button>
          {status === 'recording' ? <button className="button-danger wide-button" onClick={() => void stopMicrophone()}>Parar e analisar</button> : <button className="button-secondary wide-button" disabled={busy} onClick={() => void startMicrophone()}>Iniciar microfone</button>}
          <div className="capture-state"><span className={status === 'recording' ? 'capture-live' : ''}>{phase}</span><small>{sourceName}</small></div>
          {busy && status !== 'recording' && <div className="progress"><i style={{ width: `${progress * 100}%` }} /></div>}
          {status === 'recording' && <div className="capture-proof"><span>{live?.framesReceived ?? 0} frames</span><strong>{live?.currentChord?.chord ?? '…'}</strong><span>{formatTime(live?.elapsedMs ?? 0)}</span></div>}
          <p className="privacy-line"><span>●</span> Áudio processado no dispositivo</p>
          {error && <p className="error-message" role="alert">{error}</p>}
        </div>
      </section>

      {(result || status === 'recording') && <section className="decipher-now">
        <article className="panel"><span>Anterior</span><strong>{status === 'recording' ? previousLiveChord : events[Math.max(0, events.findIndex((event) => event.id === selectedId) - 1)]?.chord ?? '—'}</strong></article>
        <article className="panel current"><span>Acorde atual</span><strong>{status === 'recording' ? live?.currentChord?.chord ?? '…' : currentResultChord}</strong><small>{status === 'recording' ? `${Math.round((live?.currentChord?.confidence ?? 0) * 100)}% instantâneo` : selected ? `${Math.round(selected.confidence * 100)}% de confiança` : ''}</small></article>
        <article className="panel"><span>Tonalidade · BPM</span><strong>{result?.key.primary?.label ?? 'Em análise'}</strong><small>{result?.beat.bpm ? `${result.beat.bpm} BPM · ${Math.round(result.beat.confidence * 100)}%` : 'pulso incerto'}</small></article>
      </section>}

      {result && <>
        <section className="panel decipher-overview">
          <div className="section-heading"><div><p className="eyebrow">Mapa harmônico editável</p><h2>{sourceName}</h2></div><span>{formatTime(result.durationMs)} · {events.length} eventos</span></div>
          <Waveform values={result.waveform} />
          <HarmonicTimeline events={events} sections={sections} onSelect={selectEvent} selectedId={selectedId} />
        </section>
        <section className="decipher-workspace">
          <article className="panel chord-editor">
            <p className="eyebrow">Correção humana</p><h2>{selected ? `Editar ${selected.chord}` : 'Selecione um acorde'}</h2>
            <label>Símbolo do acorde<input value={chordInput} disabled={!selected} onChange={(event) => setChordInput(event.target.value)} /></label>
            <div className="editor-actions">
              <button className="button-secondary" disabled={!selected} onClick={applyChord}>Aplicar</button>
              <button className="button-quiet" disabled={!selected} onClick={() => selected && updateEvents(splitChord(events, selected.id))}>Dividir</button>
              <button className="button-quiet" disabled={!selected} onClick={() => selected && updateEvents(mergeChordWithNext(events, selected.id))}>Unir ao próximo</button>
              <button className="button-danger" disabled={!selected} onClick={() => selected && updateEvents(deleteChord(events, selected.id))}>Excluir</button>
            </div>
            <div className="transpose-actions"><span>Transpor cifra</span><button onClick={() => updateEvents(transposeEvents(events, -1))}>−1</button><button onClick={() => updateEvents(transposeEvents(events, 1))}>+1</button></div>
            <label>Renomear seção<select value={sections.find((section) => selected && section.startEventIndex <= events.indexOf(selected) && section.endEventIndex >= events.indexOf(selected))?.id ?? ''} onChange={(event) => { const section = sections.find((item) => item.id === event.target.value); if (section) { const name = window.prompt('Nome da seção', section.name); if (name?.trim()) setSections(renameSection(sections, section.id, name.trim())) } }}><option value="">Escolha…</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label>
          </article>
          <article className="panel analysis-evidence">
            <p className="eyebrow">Evidências e desempenho</p>
            <div className="result-metrics"><div><span>Engine</span><strong>{result.engine}</strong></div><div><span>Frames</span><strong>{result.metrics.framesProcessed}</strong></div><div><span>P95 / frame</span><strong>{result.metrics.p95FrameProcessingMs.toFixed(2)} ms</strong></div><div><span>Tempo real</span><strong>{result.metrics.realTimeFactor.toFixed(3)}×</strong></div></div>
            {selected && <><h3>Candidatos no frame</h3><ol className="harmonic-candidates">{result.frames.find((frame) => frame.timestampMs >= selected.startMs)?.candidates.slice(0, 5).map((candidate) => <li key={candidate.chord}><strong>{candidate.chord}</strong><span>{Math.round(candidate.confidence * 100)}%</span></li>)}</ol></>}
            <p className="reliability-note">Acordes marcados “revisar” têm baixa confiança ou duração curta. As seções indicam padrões repetidos, não verso/refrão.</p>
            <button className="button-quiet" onClick={() => downloadJson('cifrai-harmonic-analysis.json', { ...result, chordEvents: events, sections })}>Exportar JSON</button>
          </article>
        </section>
      </>}
    </main>
  )
}
