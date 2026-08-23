import { useMemo, useState } from 'react'
import type { OfflineAnalysisResult } from '../audio/offlineAnalyzer'
import { LivePositionTracker } from '../live/positionTracker'
import { normalizeMelodyEvents } from '../melody/melodyRepresentation'
import { ProgressiveSongRecognizer } from '../music/matching/songRecognitionEngine'
import type { Song } from '../types/song'
import { KeyPanel } from './KeyPanel'
import { MelodyTimeline } from './MelodyTimeline'

type DiagnosticTab = 'Pitch' | 'Melody' | 'Key' | 'Recognition' | 'Alignment' | 'Live' | 'Harmony'
const TABS: DiagnosticTab[] = ['Pitch', 'Melody', 'Key', 'Recognition', 'Alignment', 'Live', 'Harmony']

export function DiagnosticsTabs({ result, songs }: { result: OfflineAnalysisResult; songs: Song[] }) {
  const [tab, setTab] = useState<DiagnosticTab>('Pitch')
  const diagnostics = useMemo(() => {
    const query = normalizeMelodyEvents(result.notes)
    const recognizer = new ProgressiveSongRecognizer()
    recognizer.setLibrary(songs)
    recognizer.evaluate(query)
    const recognition = recognizer.evaluate(query)
    const candidate = recognition.locked ?? recognition.candidates[0] ?? null
    const song = songs.find((item) => item.id === candidate?.songId) ?? null
    const version = song?.versions.find((item) => item.id === candidate?.versionId) ?? null
    const live = song && version ? new LivePositionTracker(song, version).update(query, result.durationMs) : null
    return { query, recognition, candidate, song, version, live }
  }, [result, songs])

  return (
    <section className="panel diagnostics-workbench">
      <div className="diagnostic-tabs" role="tablist" aria-label="Diagnósticos internos">{TABS.map((item) => <button role="tab" aria-selected={tab === item} className={tab === item ? 'tab-active' : ''} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>
      {tab === 'Pitch' && <div className="diagnostic-pane"><div className="latency-grid"><div><span>Audio buffer latency</span><strong>{result.latency.audioBufferLatencyMs.toFixed(2)} ms</strong></div><div><span>Pitch analysis latency</span><strong>{result.latency.pitchAnalysisLatencyMs.toFixed(2)} ms</strong></div><div><span>Melody stabilization</span><strong>{result.latency.melodyStabilizationLatencyMs.toFixed(2)} ms</strong></div><div><span>UI latency</span><strong>não medida offline</strong></div></div><p className="debug-note">Essas camadas não representam latência acústica total do dispositivo.</p></div>}
      {tab === 'Melody' && <div className="diagnostic-pane"><MelodyTimeline trace={result.trace} notes={result.notes} rejected={result.rejectedEvents} /></div>}
      {tab === 'Key' && <div className="diagnostic-pane compact-key"><KeyPanel estimate={result.keyEstimate} /><p>Para música desconhecida, este centro tonal é apenas auxiliar. Após reconhecimento, prevalece referência + transposição.</p></div>}
      {tab === 'Recognition' && <div className="diagnostic-pane"><pre>Entrada: {diagnostics.query.intervals.map((value) => value > 0 ? `+${value}` : value).join(' ') || '—'}</pre>{diagnostics.recognition.candidates.slice(0, 5).map((candidate) => <div className="diagnostic-candidate" key={candidate.versionId}><strong>{candidate.title}</strong><span>score {candidate.matchScore.toFixed(3)}</span><small>fingerprint {candidate.fingerprintScore.toFixed(3)} · DTW {candidate.alignmentScore.toFixed(3)}</small></div>)}</div>}
      {tab === 'Alignment' && <div className="diagnostic-pane"><dl className="debug-grid"><div><dt>Referência</dt><dd>{diagnostics.candidate?.title ?? '—'}</dd></div><div><dt>Posição</dt><dd>{diagnostics.candidate ? `${diagnostics.candidate.matchedStartIndex + 1}–${diagnostics.candidate.matchedEndIndex + 1}` : '—'}</dd></div><div><dt>Transposição</dt><dd>{diagnostics.candidate?.transposition ?? '—'}</dd></div><div><dt>Confiança transposição</dt><dd>{diagnostics.candidate ? `${Math.round(diagnostics.candidate.transpositionConfidence * 100)}%` : '—'}</dd></div><div><dt>Alignment score</dt><dd>{diagnostics.candidate?.alignmentScore.toFixed(3) ?? '—'}</dd></div><div><dt>Match score</dt><dd>{diagnostics.candidate?.matchScore.toFixed(3) ?? '—'}</dd></div></dl></div>}
      {tab === 'Live' && <div className="diagnostic-pane"><dl className="debug-grid"><div><dt>Status</dt><dd>{diagnostics.live?.status ?? 'sem música reconhecida'}</dd></div><div><dt>Seção</dt><dd>{diagnostics.live?.currentSection?.name ?? '—'}</dd></div><div><dt>Acorde atual</dt><dd>{diagnostics.live?.currentChord?.chord ?? '—'}</dd></div><div><dt>Próximo</dt><dd>{diagnostics.live?.nextChord?.chord ?? '—'}</dd></div><div><dt>Tempo factor</dt><dd>{diagnostics.live?.tempoFactor.toFixed(2) ?? '—'}</dd></div><div><dt>Live latency</dt><dd>{diagnostics.live?.processingTimeMs.toFixed(3) ?? '—'} ms</dd></div></dl></div>}
      {tab === 'Harmony' && <div className="diagnostic-pane">{diagnostics.version ? diagnostics.version.harmony.map((event) => <div className="harmony-debug-event" key={event.id}><strong>{event.chord}</strong><span>melody {event.startEventIndex + 1}–{event.endEventIndex + 1}</span><small>beat {event.startBeat.toFixed(2)} · {event.durationBeats.toFixed(2)} beats</small></div>) : <p className="empty-copy">Reconheça uma música do banco para inspecionar sua harmonia.</p>}</div>}
    </section>
  )
}
