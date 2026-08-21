import { useEffect, useRef, useState } from 'react'
import { DebugPanel } from '../components/DebugPanel'
import { HistoryStrip } from '../components/HistoryStrip'
import { KeyPanel } from '../components/KeyPanel'
import { PitchDisplay } from '../components/PitchDisplay'
import { SessionPanel } from '../components/SessionPanel'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { saveSession } from '../storage/sessionStore'
import type { TestScenario, TestSession } from '../types/music'

export function HomePage() {
  const analysis = useAudioAnalysis()
  const stopAnalysis = analysis.stop
  const [scenario, setScenario] = useState<TestScenario>('clean-quiet')
  const [isTesting, setTesting] = useState(false)
  const [summary, setSummary] = useState<TestSession | null>(null)
  const testStartedAt = useRef<{ monotonic: number; iso: string } | null>(null)
  const keyChanges = useRef<TestSession['keyChanges']>([])
  const previousKey = useRef<string | null>(null)
  const isListening = analysis.status === 'listening'

  useEffect(() => {
    if (!isTesting || !analysis.keyEstimate.primary || analysis.keyEstimate.status === 'insufficient') return
    const label = analysis.keyEstimate.ambiguityLabel ?? analysis.keyEstimate.primary.label
    if (label !== previousKey.current) {
      keyChanges.current.push({
        timestamp: performance.now() - (testStartedAt.current?.monotonic ?? performance.now()),
        key: label,
        confidence: analysis.keyEstimate.primary.confidence,
      })
      previousKey.current = label
    }
  }, [analysis.keyEstimate, isTesting])

  useEffect(() => () => { void stopAnalysis() }, [stopAnalysis])

  const startTest = () => {
    analysis.reset()
    setSummary(null)
    testStartedAt.current = { monotonic: performance.now(), iso: new Date().toISOString() }
    keyChanges.current = []
    previousKey.current = null
    setTesting(true)
  }

  const endTest = () => {
    const started = testStartedAt.current
    if (!started) return
    const endedAt = new Date()
    const notes = [...analysis.recentNotes]
    const averageNoteConfidence = notes.length
      ? notes.reduce((sum, note) => sum + note.confidence, 0) / notes.length
      : 0
    const session: TestSession = {
      id: crypto.randomUUID?.() ?? `${Date.now()}`,
      startedAt: started.iso,
      endedAt: endedAt.toISOString(),
      scenario,
      durationMs: performance.now() - started.monotonic,
      notes,
      averageNoteConfidence,
      finalKey: analysis.keyEstimate,
      keyChanges: [...keyChanges.current],
      metrics: {
        samplesProcessed: analysis.diagnostics.samplesProcessed,
        framesProcessed: analysis.diagnostics.framesProcessed,
        averageProcessingMs: analysis.diagnostics.averageProcessingMs,
        maxProcessingMs: analysis.diagnostics.maxProcessingMs,
        averagePitchIntervalMs: analysis.diagnostics.averagePitchIntervalMs,
      },
      environment: {
        userAgent: navigator.userAgent,
        sampleRate: analysis.diagnostics.sampleRate,
        frameSize: analysis.diagnostics.frameSize,
        hopSize: analysis.diagnostics.hopSize,
      },
    }
    setTesting(false)
    setSummary(session)
    testStartedAt.current = null
    void saveSession(session).catch((error: unknown) => console.warn('Não foi possível persistir a sessão.', error))
  }

  const toggleMicrophone = async () => {
    if (isListening) {
      if (isTesting) endTest()
      await analysis.stop()
    } else {
      await analysis.start()
    }
  }

  return (
    <main>
      <section className="hero">
        <div>
          <span className="phase-badge">Fase 1 · prova de conceito</span>
          <h1>Escute a voz.<br /><em>Meça a música.</em></h1>
          <p>Pitch e tonalidade estimados localmente, em tempo real, para descobrir a viabilidade técnica em dispositivos reais.</p>
        </div>
        <div className="mic-control panel">
          <div className="status-row">
            <span className={`status-dot status-${analysis.status}`} />
            <span>{analysis.status === 'requesting' ? 'Solicitando acesso' : isListening ? 'Ouvindo' : analysis.status === 'error' ? 'Erro' : 'Microfone desligado'}</span>
            {isListening && <span className={`signal-pill ${analysis.signalSufficient ? 'signal-good' : ''}`}>{analysis.signalSufficient ? 'Sinal musical' : 'Sinal insuficiente'}</span>}
          </div>
          <button className="microphone-button" disabled={analysis.status === 'requesting'} onClick={toggleMicrophone}>
            <span aria-hidden="true" className="mic-icon" />
            {analysis.status === 'requesting' ? 'Aguarde…' : isListening ? 'Parar microfone' : 'Iniciar microfone'}
          </button>
          <p className="privacy-line"><span aria-hidden="true">⌁</span> Seu áudio é analisado neste dispositivo. Nada é enviado.</p>
          {analysis.error && <p className="error-message" role="alert">{analysis.error}</p>}
        </div>
      </section>

      <section className="analysis-grid">
        <PitchDisplay pitch={analysis.currentPitch} />
        <KeyPanel estimate={analysis.keyEstimate} />
      </section>
      <HistoryStrip notes={analysis.recentNotes} />
      <section className="secondary-grid">
        <SessionPanel
          isListening={isListening}
          isTesting={isTesting}
          scenario={scenario}
          onScenarioChange={setScenario}
          onStart={startTest}
          onEnd={endTest}
          summary={summary}
        />
        <DebugPanel diagnostics={analysis.diagnostics} detectorName={analysis.detectorName} />
      </section>
    </main>
  )
}
