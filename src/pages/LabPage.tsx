import { useRef, useState } from 'react'
import { analyzeSamples, createSyntheticMelody, type OfflineAnalysisResult } from '../audio/offlineAnalyzer'
import { HistoryStrip } from '../components/HistoryStrip'
import { DiagnosticsTabs } from '../components/DiagnosticsTabs'
import { KeyPanel } from '../components/KeyPanel'
import { PitchDisplay } from '../components/PitchDisplay'
import type { KeyEstimate, MelodyNote, MusicalPitch } from '../types/music'
import { downloadJson } from '../utils/download'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { DeterministicChordRecognitionEngine } from '../music/harmonic/deterministicChordEngine'
import type { HarmonicAnalysisResult } from '../types/harmonicAnalysis'
import { HarmonicLabDiagnostics } from '../components/HarmonicLabDiagnostics'

const EMPTY_KEY: KeyEstimate = { status: 'insufficient', primary: null, alternatives: [], evidenceMs: 0, noteCount: 0 }

function audioBufferToMono(buffer: AudioBuffer): Float32Array {
  const mono = new Float32Array(buffer.length)
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const source = buffer.getChannelData(channel)
    for (let index = 0; index < source.length; index += 1) {
      mono[index] = (mono[index] ?? 0) + (source[index] ?? 0) / buffer.numberOfChannels
    }
  }
  return mono
}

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
  const inputRef = useRef<HTMLInputElement>(null)

  const runAnalysis = async (samples: Float32Array, sampleRate: number, name: string) => {
    setAnalyzing(true)
    setError(null)
    setProgress(0)
    setNotes([])
    setPitch(null)
    setKeyEstimate(EMPTY_KEY)
    setSourceName(name)
    try {
      const final = await analyzeSamples(samples, sampleRate, (update) => {
        setProgress(update.progress)
        setPitch(update.pitch)
        setNotes(update.notes)
        setKeyEstimate(update.keyEstimate)
      })
      const harmony = await new DeterministicChordRecognitionEngine().analyze(samples, sampleRate, name)
      setResult(final)
      setHarmonicResult(harmony)
      setNotes(final.notes)
      setKeyEstimate(final.keyEstimate)
      setProgress(1)
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : 'Falha ao analisar a fonte.')
    } finally {
      setAnalyzing(false)
    }
  }

  const analyzeFile = async (file: File) => {
    const context = new AudioContext()
    try {
      const decoded = await context.decodeAudioData(await file.arrayBuffer())
      await runAnalysis(audioBufferToMono(decoded), decoded.sampleRate, file.name)
    } catch {
      setError('O navegador não conseguiu decodificar este arquivo. Tente WAV PCM ou um MP3 compatível com o dispositivo.')
    } finally {
      await context.close()
    }
  }

  const analyzeSynthetic = () => {
    const sampleRate = 48_000
    void runAnalysis(createSyntheticMelody(undefined, sampleRate), sampleRate, 'Sinal sintético · G maior')
  }

  return (
    <main>
      <section className="lab-hero">
        <div>
          <span className="phase-badge">Laboratório repetível</span>
          <h1>Teste o motor<br /><em>sem o microfone.</em></h1>
          <p>Alimente o mesmo pipeline com áudio decodificado no navegador ou com uma melodia sintética conhecida.</p>
        </div>
        <div className="lab-source panel">
          <input
            ref={inputRef}
            type="file"
            accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp3,.wav,.mp3"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void analyzeFile(file)
              event.target.value = ''
            }}
          />
          <button className="microphone-button" disabled={isAnalyzing} onClick={() => inputRef.current?.click()}>Selecionar WAV ou MP3</button>
          <button className="button-secondary" disabled={isAnalyzing} onClick={analyzeSynthetic}>Gerar sinal sintético</button>
          <p>{sourceName}</p>
          {isAnalyzing && <div className="progress"><i style={{ width: `${progress * 100}%` }} /></div>}
          {error && <p className="error-message" role="alert">{error}</p>}
        </div>
      </section>

      <section className="analysis-grid">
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
        {harmonicResult && <HarmonicLabDiagnostics result={harmonicResult} />}
        </>
      )}
    </main>
  )
}
