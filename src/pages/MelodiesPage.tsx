import { useEffect, useMemo, useRef, useState } from 'react'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { createMelodyReference, normalizeMelodyEvents, restoreMelodyReference } from '../melody/melodyRepresentation'
import { SubsequenceDtwMelodyMatcher } from '../melody/subsequenceDtwMatcher'
import { midiToNoteParts } from '../music/noteUtils'
import {
  deleteMelodyReference,
  listMelodyReferences,
  saveMelodyReference,
  saveMelodyReferences,
} from '../storage/melodyReferenceStore'
import type { MelodyReference, MelodySequence } from '../types/melodyMatching'
import { downloadJson } from '../utils/download'

type MelodyView = 'register' | 'library' | 'recognize'

const matcher = new SubsequenceDtwMelodyMatcher({ minimumQueryEvents: 5 })

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}

function noteList(sequence: MelodySequence | null): string {
  if (!sequence?.midi.length) return '—'
  return sequence.midi.map((midi) => midiToNoteParts(midi).note).join(' · ')
}

function confidenceLabel(status: ReturnType<typeof matcher.evaluate>['status']): string {
  if (status === 'high') return 'Alta correspondência'
  if (status === 'medium') return 'Possível correspondência'
  if (status === 'ambiguous') return 'Resultado ambíguo'
  if (status === 'no-match') return 'Sem correspondência suficiente'
  return 'Informação insuficiente'
}

export function MelodiesPage() {
  const analysis = useAudioAnalysis()
  const [view, setView] = useState<MelodyView>('register')
  const [references, setReferences] = useState<MelodyReference[]>([])
  const [name, setName] = useState('')
  const [artist, setArtist] = useState('')
  const [captured, setCaptured] = useState<MelodySequence | null>(null)
  const [capturedKey, setCapturedKey] = useState<string | undefined>()
  const [isCapturing, setCapturing] = useState(false)
  const [isRecognizing, setRecognizing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const stopAnalysis = analysis.stop
  const captureActive = isCapturing && analysis.status !== 'error'
  const recognitionActive = isRecognizing && analysis.status !== 'error'

  const query = useMemo(() => normalizeMelodyEvents(analysis.recentNotes), [analysis.recentNotes])
  const evaluation = useMemo(() => matcher.evaluate(query, references), [query, references])
  const bestReference = evaluation.best
    ? references.find((reference) => reference.id === evaluation.best?.referenceId) ?? null
    : null

  const refreshReferences = async () => {
    try {
      setReferences(await listMelodyReferences())
    } catch (storageError) {
      setError(storageError instanceof Error ? storageError.message : 'Não foi possível abrir a biblioteca local.')
    }
  }

  useEffect(() => {
    let active = true
    void listMelodyReferences().then(
      (stored) => { if (active) setReferences(stored) },
      (storageError: unknown) => {
        if (active) setError(storageError instanceof Error ? storageError.message : 'Não foi possível abrir a biblioteca local.')
      },
    )
    return () => { active = false }
  }, [])
  useEffect(() => () => { void stopAnalysis() }, [stopAnalysis])

  const changeView = async (nextView: MelodyView) => {
    if (analysis.status === 'listening' || analysis.status === 'requesting') await analysis.stop()
    setCapturing(false)
    setRecognizing(false)
    setMessage(null)
    setError(null)
    setView(nextView)
  }

  const startCapture = async () => {
    setError(null)
    setMessage(null)
    setCaptured(null)
    analysis.reset()
    setCapturing(true)
    setCapturing(await analysis.start())
  }

  const finishCapture = async () => {
    const notes = [...analysis.recentNotes]
    const key = analysis.keyEstimate.primary?.label
    await analysis.stop()
    setCapturing(false)
    const sequence = normalizeMelodyEvents(notes)
    setCaptured(sequence)
    setCapturedKey(key)
    if (sequence.events.length < 4) {
      setError('Poucos eventos válidos. Cante pelo menos quatro notas estáveis e tente novamente.')
    } else {
      setMessage(`${sequence.events.length} eventos válidos prontos para salvar.`)
    }
  }

  const saveCapture = async () => {
    if (!captured) return
    try {
      const reference = createMelodyReference(name, captured.originalEvents, {
        artist,
        referenceKey: capturedKey,
      })
      await saveMelodyReference(reference)
      await refreshReferences()
      setCaptured(null)
      setName('')
      setArtist('')
      setMessage(`“${reference.name}” foi salva somente neste dispositivo.`)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar a referência.')
    }
  }

  const importJson = async (file: File) => {
    setError(null)
    try {
      const parsed = JSON.parse(await file.text()) as unknown
      const values = Array.isArray(parsed) ? parsed : [parsed]
      const imported = values.map(restoreMelodyReference)
      await saveMelodyReferences(imported)
      await refreshReferences()
      setMessage(`${imported.length} referência(s) importada(s).`)
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'JSON inválido.')
    }
  }

  const removeReference = async (reference: MelodyReference) => {
    if (!window.confirm(`Excluir a referência “${reference.name}” deste dispositivo?`)) return
    await deleteMelodyReference(reference.id)
    await refreshReferences()
  }

  const startRecognition = async () => {
    if (!references.length) {
      setError('Cadastre ou importe pelo menos uma referência primeiro.')
      return
    }
    setError(null)
    setMessage(null)
    analysis.reset()
    setRecognizing(true)
    setRecognizing(await analysis.start())
  }

  const stopRecognition = async () => {
    await analysis.stop()
    setRecognizing(false)
  }

  return (
    <main>
      <section className="melody-hero">
        <span className="phase-badge">Fase 2 · matching melódico</span>
        <h1>Reconheça a frase.<br /><em>Ignore o tom.</em></h1>
        <p>Referências e áudio permanecem neste dispositivo. A comparação usa intervalos, contorno, duração relativa e alinhamento de subsequência.</p>
      </section>

      <div className="melody-tabs" role="tablist" aria-label="Ferramentas de melodias">
        <button role="tab" aria-selected={view === 'register'} className={view === 'register' ? 'tab-active' : ''} onClick={() => void changeView('register')}>Cadastrar referência</button>
        <button role="tab" aria-selected={view === 'library'} className={view === 'library' ? 'tab-active' : ''} onClick={() => void changeView('library')}>Biblioteca <span>{references.length}</span></button>
        <button role="tab" aria-selected={view === 'recognize'} className={view === 'recognize' ? 'tab-active' : ''} onClick={() => void changeView('recognize')}>Reconhecer</button>
      </div>

      {(message || error || analysis.error) && (
        <div className={error || analysis.error ? 'error-message phase-message' : 'success-message phase-message'} role="status">
          {error ?? analysis.error ?? message}
        </div>
      )}

      {view === 'register' && (
        <section className="melody-workspace">
          <div className="panel melody-form">
            <div className="section-heading"><div><p className="eyebrow">Cadastro local</p><h2>Cadastrar melodia</h2></div></div>
            <label className="field-label" htmlFor="melody-name">Nome da referência</label>
            <input id="melody-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Teste 01" />
            <label className="field-label" htmlFor="melody-artist">Artista (opcional)</label>
            <input id="melody-artist" value={artist} onChange={(event) => setArtist(event.target.value)} placeholder="Nome para organização" />
            <div className="capture-status">
              <span className={`status-dot ${captureActive ? 'status-listening' : ''}`} />
              {captureActive ? 'Gravando referência…' : 'Pronto para captar uma frase limpa'}
            </div>
            {captureActive
              ? <button className="button-danger wide-button" onClick={() => void finishCapture()}>Finalizar referência</button>
              : <button className="microphone-button" disabled={analysis.status === 'requesting'} onClick={() => void startCapture()}>Gravar referência</button>}
            <p className="privacy-line"><span aria-hidden="true">⌁</span> Nenhum áudio é gravado ou enviado; somente eventos de notas são preservados.</p>
          </div>

          <div className="panel melody-preview">
            <p className="eyebrow">Prévia normalizada</p>
            <h2>{captured ? `${captured.events.length} eventos` : 'Cante uma referência'}</h2>
            <p className="sequence-notes">{noteList(captured)}</p>
            {captured && (
              <>
                <dl className="compact-debug">
                  <div><dt>Intervalos</dt><dd>{captured.intervals.map(signed).join('  ') || '—'}</dd></div>
                  <div><dt>Contorno</dt><dd>{captured.contour.map((item) => item === 'up' ? '↑' : item === 'down' ? '↓' : '→').join(' ') || '—'}</dd></div>
                  <div><dt>Duração relativa</dt><dd>{captured.normalizedDurations.map((value) => value.toFixed(2)).join(' ')}</dd></div>
                  <div><dt>Tom estimado</dt><dd>{capturedKey ?? 'não determinado'}</dd></div>
                </dl>
                <button className="button-secondary wide-button" disabled={!name.trim() || captured.events.length < 4} onClick={() => void saveCapture()}>Salvar referência</button>
              </>
            )}
          </div>
        </section>
      )}

      {view === 'library' && (
        <section className="panel melody-library">
          <div className="section-heading">
            <div><p className="eyebrow">IndexedDB local</p><h2>Biblioteca de referências</h2></div>
            <div className="library-actions">
              <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void importJson(file)
                event.target.value = ''
              }} />
              <button className="button-quiet" onClick={() => importRef.current?.click()}>Importar JSON</button>
              <button className="button-quiet" disabled={!references.length} onClick={() => downloadJson('cifrailab-melody-library.json', references)}>Exportar biblioteca</button>
            </div>
          </div>
          {!references.length ? <p className="empty-copy library-empty">Nenhuma referência cadastrada neste dispositivo.</p> : (
            <div className="reference-list">
              {references.map((reference) => (
                <article key={reference.id} className="reference-card">
                  <div><h3>{reference.name}</h3><p>{reference.artist ?? 'Sem artista'} · {reference.sequence.events.length} eventos</p></div>
                  <p className="sequence-notes">{noteList(reference.sequence)}</p>
                  <div className="reference-meta"><span>{reference.referenceKey ?? 'Tom não definido'}</span><span>{new Date(reference.createdAt).toLocaleDateString('pt-BR')}</span></div>
                  <button className="button-quiet" onClick={() => void removeReference(reference)}>Excluir</button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {view === 'recognize' && (
        <section className="melody-workspace recognize-workspace">
          <div className="panel recognition-control">
            <div className="section-heading"><div><p className="eyebrow">Matching progressivo</p><h2>Reconhecer melodia</h2></div><span>{references.length} referências</span></div>
            <div className="capture-status"><span className={`status-dot ${recognitionActive ? 'status-listening' : ''}`} />{recognitionActive ? 'Ouvindo…' : 'Microfone desligado'}</div>
            {recognitionActive
              ? <button className="button-danger wide-button" onClick={() => void stopRecognition()}>Parar</button>
              : <button className="microphone-button" onClick={() => void startRecognition()}>OUVIR</button>}
            <p className="eyebrow query-label">Notas reconhecidas</p>
            <p className="sequence-notes">{noteList(query)}</p>
            <p className="recognition-hint">{query.events.length < evaluation.minimumEvents ? `${query.events.length}/${evaluation.minimumEvents} eventos mínimos` : `${query.events.length} eventos comparados`}</p>
          </div>

          <div className={`panel match-result match-${evaluation.status}`}>
            <p className="eyebrow">Melodia provável</p>
            <h2>{evaluation.best?.referenceName ?? confidenceLabel(evaluation.status)}</h2>
            <span className="match-status">{confidenceLabel(evaluation.status)}</span>
            {evaluation.best && (
              <>
                <div className="match-score">{percent(evaluation.best.similarity)}</div>
                <div className="result-metrics match-metrics">
                  <div><span>Referência</span><strong>{bestReference?.referenceKey ?? '—'}</strong></div>
                  <div><span>Tom cantado</span><strong>{analysis.keyEstimate.primary?.label ?? '—'}</strong></div>
                  <div><span>Transposição</span><strong>{signed(evaluation.best.estimatedTransposition)} semitons</strong></div>
                  <div><span>Posição</span><strong>{evaluation.best.matchedStartIndex + 1}–{evaluation.best.matchedEndIndex + 1}</strong></div>
                </div>
              </>
            )}
          </div>

          <section className="panel candidates-panel">
            <div className="section-heading"><div><p className="eyebrow">Ranking</p><h2>Possíveis correspondências</h2></div><span>{evaluation.processingTimeMs.toFixed(2)} ms</span></div>
            {!evaluation.results.length ? <p className="empty-copy">Aguardando informação melódica suficiente.</p> : (
              <ol className="candidate-list">
                {evaluation.results.slice(0, 5).map((result) => (
                  <li key={result.referenceId}><div><strong>{result.referenceName}</strong><span>posição {result.matchedStartIndex + 1}–{result.matchedEndIndex + 1}</span></div><b>{percent(result.similarity)}</b></li>
                ))}
              </ol>
            )}
          </section>

          <details className="panel debug-panel melody-debug">
            <summary>Debug do matching<span>Eventos, normalização, alinhamento e margem</span></summary>
            <dl className="debug-grid">
              <div><dt>Eventos recebidos</dt><dd>{analysis.recentNotes.length}</dd></div>
              <div><dt>Eventos normalizados</dt><dd>{query.events.length}</dd></div>
              <div className="debug-wide"><dt>Sequência</dt><dd>{noteList(query)}</dd></div>
              <div className="debug-wide"><dt>Intervalos</dt><dd>{query.intervals.map(signed).join(' ') || '—'}</dd></div>
              <div><dt>Contorno</dt><dd>{query.contour.map((item) => item === 'up' ? '↑' : item === 'down' ? '↓' : '→').join(' ') || '—'}</dd></div>
              <div><dt>Durações</dt><dd>{query.normalizedDurations.map((value) => value.toFixed(2)).join(' ') || '—'}</dd></div>
              <div><dt>Candidato atual</dt><dd>{evaluation.best?.referenceName ?? '—'}</dd></div>
              <div><dt>Score</dt><dd>{evaluation.best ? percent(evaluation.best.similarity) : '—'}</dd></div>
              <div><dt>Segundo candidato</dt><dd>{evaluation.second?.referenceName ?? '—'}</dd></div>
              <div><dt>Margem</dt><dd>{percent(evaluation.margin)}</dd></div>
              <div><dt>Posição estimada</dt><dd>{evaluation.best ? `${evaluation.best.matchedStartIndex + 1}–${evaluation.best.matchedEndIndex + 1}` : '—'}</dd></div>
              <div><dt>Processamento</dt><dd>{evaluation.processingTimeMs.toFixed(3)} ms</dd></div>
            </dl>
          </details>
        </section>
      )}
    </main>
  )
}
