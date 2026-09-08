import { useEffect, useRef, useState } from 'react'
import { analyzeSamples, createSyntheticMelody, type OfflineAnalysisResult } from '../audio/offlineAnalyzer'
import { decodeAudioFile } from '../audio/audioFileDecoder'
import { HistoryStrip } from '../components/HistoryStrip'
import { DiagnosticsTabs } from '../components/DiagnosticsTabs'
import { KeyPanel } from '../components/KeyPanel'
import { PitchDisplay } from '../components/PitchDisplay'
import type { KeyEstimate, MelodyNote, MusicalPitch } from '../types/music'
import { downloadJson } from '../utils/download'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { DeterministicChordRecognitionEngine } from '../music/harmonic/deterministicChordEngine'
import { HARMONIC_SAMPLE_RATE } from '../music/harmonic/harmonicSampleRate'
import type { HarmonicAnalysisResult } from '../types/harmonicAnalysis'
import { HarmonicLabDiagnostics } from '../components/HarmonicLabDiagnostics'
import { createSyntheticChordProgression } from '../music/harmonic/testSignal'
import { ChurchVocalPanel } from '../components/ChurchVocalPanel'

const EMPTY_KEY: KeyEstimate = { status: 'insufficient', primary: null, alternatives: [], evidenceMs: 0, noteCount: 0 }

export function LabPage() {
  const library = useSongLibrary()
  const [isAnalyzing, setAnalyzing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [pitch, setPitch] = useState<MusicalPitch | null>(null)
  const [notes, setNotes] = useState<MelodyNote[]>([])
  const [keyEstimate, setKeyEstimate] = useState<KeyEstimate>(EMPTY_KEY)
  const [result, setResult] = useState<OfflineAnalysisResult | null>(null)
  const [harmonicResult, setHarmonicResult] = useState<HarmonicAnalysisResult | null>(null)
  const [sourceName, setSourceName] = useState<string>('Nenhuma fonte analisada')
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'harmony' | 'melody' | 'church'>('harmony')
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const runAnalysis = async (samples: Float32Array, sampleRate: number, name: string, controller: AbortController) => {
    if (controller.signal.aborted) return
    setAnalyzing(true)
    setError(null)
    setProgress(0)
    setNotes([])
    setPitch(null)
    setKeyEstimate(EMPTY_KEY)
    setSourceName(name)
    try {
      if (tab === 'harmony') {
        const harmony = await new DeterministicChordRecognitionEngine().analyze(samples, sampleRate, name, (update) => {
          if (!controller.signal.aborted) setProgress(update.progress)
        }, controller.signal)
        if (!controller.signal.aborted) { setHarmonicResult(harmony); setProgress(1) }
      } else {
        const final = await analyzeSamples(samples, sampleRate, (update) => {
          if (controller.signal.aborted) throw new DOMException('Análise cancelada', 'AbortError')
          setProgress(update.progress)
          setPitch(update.pitch)
          setNotes(update.notes)
          setKeyEstimate(update.keyEstimate)
        })
        if (!controller.signal.aborted) {
          setResult(final); setNotes(final.notes); setKeyEstimate(final.keyEstimate); setProgress(1)
        }
      }
    } catch (analysisError) {
      if (!controller.signal.aborted) setError(analysisError instanceof Error ? analysisError.message : 'Falha ao analisar a fonte.')
    } finally {
      if (!controller.signal.aborted) setAnalyzing(false)
    }
  }

  const begin = () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setAnalyzing(true); setProgress(0); setError(null); setResult(null); setHarmonicResult(null)
    return controller
  }

  const analyzeFile = async (file: File) => {
    const controller = begin()
    setSourceName(file.name)
    try {
      const decoded = await decodeAudioFile(file, tab === 'harmony' ? { sampleRate: HARMONIC_SAMPLE_RATE } : undefined)
      await runAnalysis(decoded.samples, decoded.sampleRate, file.name, controller)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Falha ao decodificar o arquivo.')
    } finally {
      if (!controller.signal.aborted) setAnalyzing(false)
    }
  }

  const analyzeSynthetic = () => {
    const sampleRate = 48_000
    const controller = begin()
    const samples = tab === 'harmony' ? createSyntheticChordProgression([{ chord: 'C', durationSeconds: 2 }, { chord: 'F', durationSeconds: 2 }, { chord: 'G', durationSeconds: 2 }, { chord: 'C', durationSeconds: 2 }], sampleRate) : createSyntheticMelody(undefined, sampleRate)
    void runAnalysis(samples, sampleRate, tab === 'harmony' ? 'Sinal sintético polifônico · teste de engenharia' : 'Melodia sintética · G maior', controller)
  }

  return (
    <main>
      <div className="lab-mode-tabs" role="tablist" aria-label="Motor do laboratório">{(['harmony', 'melody', 'church'] as const).map((mode) => <button key={mode} role="tab" aria-selected={tab === mode} aria-controls={`${mode}-lab-panel`} className={tab === mode ? 'tab-active' : ''} disabled={isAnalyzing} onClick={() => setTab(mode)}>{({ harmony: 'Harmony', melody: 'Melodia / voz', church: 'Church Vocal' })[mode]}</button>)}</div>
      {tab === 'church' && <ChurchVocalPanel />}
      {tab !== 'church' && <section className="lab-hero">
        <div>
          <span className="phase-badge">Laboratório repetível</span>
          <h1>Teste o motor<br /><em>sem o microfone.</em></h1>
          <p>{tab === 'harmony' ? 'Inspecione acordes e tonalidade de áudio polifônico. Carregue uma gravação autorizada para avaliar o comportamento real.' : 'Inspecione pitch, melodia e reconhecimento em voz isolada pelo motor monofônico.'}</p>
        </div>
        <div className="lab-source panel">
          <input
            ref={inputRef}
            type="file"
            accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/aac,.wav,.mp3,.m4a,.aac"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void analyzeFile(file)
              event.target.value = ''
            }}
          />
          <button className="microphone-button" disabled={isAnalyzing} onClick={() => inputRef.current?.click()}>Selecionar áudio</button>
          <button className="button-secondary" disabled={isAnalyzing} onClick={analyzeSynthetic}>Gerar sinal sintético</button>
          <p>{sourceName}</p>
          {isAnalyzing && <><div className="progress"><i style={{ width: `${progress * 100}%` }} /></div><button className="button-quiet" onClick={() => { abortRef.current?.abort(); setAnalyzing(false) }}>Cancelar análise</button></>}
          {error && <p className="error-message" role="alert">{error}</p>}
        </div>
      </section>}

      {tab === 'harmony' && <div role="tabpanel" id="harmony-lab-panel" aria-label="Harmony">{harmonicResult ? <HarmonicLabDiagnostics result={harmonicResult} /> : <section className="panel harmonic-lab"><h2>Harmony</h2><p className="empty-copy">Selecione um áudio para inspecionar waveform, espectrograma, chroma, HPCP, baixo e eventos consolidados. O sinal sintético valida o pipeline, mas não mede precisão em música real.</p></section>}</div>}
      {tab === 'melody' && <div role="tabpanel" id="melody-lab-panel" aria-label="Melodia / voz"><section className="analysis-grid">
        <PitchDisplay pitch={pitch} />
        <KeyPanel estimate={keyEstimate} />
      </section>
      <HistoryStrip notes={notes} />
      {result && (
        <>
        <section className="panel lab-result">
          <div className="section-heading"><div><p className="eyebrow">Resultado</p><h2>Métricas do processamento offline</h2></div></div>
          <div className="result-metrics">
            <div><span>Duração</span><strong>{(result.durationMs / 1000).toFixed(2)} s</strong></div>
            <div><span>Frames</span><strong>{result.metrics.framesProcessed}</strong></div>
            <div><span>Média / frame</span><strong>{result.metrics.averageProcessingMs.toFixed(2)} ms</strong></div>
            <div><span>Máximo / frame</span><strong>{result.metrics.maxProcessingMs.toFixed(2)} ms</strong></div>
          </div>
          <button className="button-quiet" onClick={() => downloadJson('cifrai-lab-analysis.json', result)}>Exportar resultado JSON</button>
        </section>
        <DiagnosticsTabs result={result} songs={library.songs} />
        </>
      )}</div>}
    </main>
  )
}
