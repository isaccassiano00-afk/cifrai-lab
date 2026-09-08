import { useState } from 'react'
import type { HarmonicAnalysisResult } from '../types/harmonicAnalysis'
import { HarmonicWaveform } from './HarmonicTimeline'
import { downloadJson } from '../utils/download'

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function FeatureBars({ label, values }: { label: string; values: number[] }) {
  const maximum = Math.max(...values, 1e-9)
  return <div className="feature-bars"><strong>{label}</strong><div>{values.map((value, index) => <span key={index} title={`${NOTES[index] ?? index}: ${value.toFixed(3)}`}><i style={{ height: `${value / maximum * 100}%` }} /><small>{NOTES[index] ?? index}</small></span>)}</div></div>
}

export function HarmonicLabDiagnostics({ result }: { result: HarmonicAnalysisResult }) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const frameIndex = Math.max(0, Math.min(result.frames.length - 1, selectedIndex ?? result.frames.findIndex((frame) => frame.rms >= .004)))
  const audible = result.frames[frameIndex]
  const consolidated = result.chordEvents.find((event) => audible && event.startMs <= audible.timestampMs && event.endMs > audible.timestampMs)
  const sampledFrames = result.frames.filter((_, index) => index % Math.max(1, Math.ceil(result.frames.length / 100)) === 0)
  const selectTime = (timestamp: number) => setSelectedIndex(Math.max(0, result.frames.findIndex((frame) => frame.timestampMs >= timestamp)))
  return <section className="panel harmonic-lab">
    <div className="section-heading"><div><p className="eyebrow">Harmony DSP</p><h2>Espectro, chroma, baixo e decisões</h2></div><span>{result.engine}</span></div>
    <HarmonicWaveform values={result.waveform} />
    <div className="spectrogram" role="img" aria-label="Espectrograma logarítmico por frame">{sampledFrames.map((frame, column) => frame.spectrum.map((value, band) => <i key={`${column}-${band}`} style={{ left: `${column / Math.max(1, sampledFrames.length) * 100}%`, bottom: `${band / 48 * 100}%`, width: `${100 / Math.max(1, sampledFrames.length) + .2}%`, height: `${100 / 48 + .2}%`, opacity: Math.min(1, value * 2.8) }} />))}<span className="spectrogram-cursor" style={{ left: `${(audible?.timestampMs ?? 0) / Math.max(1, result.durationMs) * 100}%` }} /></div>
    <label className="frame-selector">Inspecionar frame · {((audible?.timestampMs ?? 0) / 1000).toFixed(2)} s / {(result.durationMs / 1000).toFixed(2)} s<input type="range" min={0} max={Math.max(0, result.frames.length - 1)} step={1} value={frameIndex} onChange={(event) => setSelectedIndex(Number(event.target.value))} /></label>
    {audible && <div className="harmonic-features"><FeatureBars label="Chroma" values={audible.chroma} /><FeatureBars label="HPCP" values={audible.hpcp} /><FeatureBars label="Baixo" values={audible.bassChroma} /></div>}
    <div className="result-metrics"><div><span>Tonalidade</span><strong>{result.key.status === 'ambiguous' ? result.key.ambiguityLabel : result.key.primary?.label ?? 'insuficiente'}</strong></div><div><span>BPM</span><strong>{result.beat.bpm ?? 'incerto'}</strong></div><div><span>Acorde consolidado selecionado</span><strong>{consolidated?.chord ?? '—'} · {Math.round((consolidated?.confidence ?? 0) * 100)}%</strong></div><div><span>P95 / frame</span><strong>{result.metrics.p95FrameProcessingMs.toFixed(2)} ms</strong></div><div><span>Memória estimada</span><strong>{(result.metrics.estimatedWorkingMemoryBytes / 1024 / 1024).toFixed(1)} MB</strong></div><div><span>Processamento total</span><strong>{result.metrics.totalProcessingMs.toFixed(0)} ms</strong></div><div><span>RMS</span><strong>{audible?.rms.toFixed(4) ?? '—'}</strong></div><div><span>Fluxo espectral</span><strong>{audible?.spectralFlux.toFixed(4) ?? '—'}</strong></div></div>
    <div className="harmonic-time-ribbon" aria-label="Timeline proporcional dos acordes">{result.chordEvents.map((event) => <button key={event.id} style={{ flexGrow: event.durationMs }} title={`${event.chord} · ${(event.startMs / 1000).toFixed(2)}–${(event.endMs / 1000).toFixed(2)} s`} className={consolidated?.id === event.id ? 'selected' : ''} onClick={() => selectTime(event.startMs)}>{event.chord}</button>)}</div>
    <div className="harmonic-debug-grid"><div><h3>Candidatos do frame selecionado</h3>{audible?.candidates.slice(0, 6).map((candidate) => <p key={candidate.chord}><strong>{candidate.chord}</strong><span>score {candidate.score.toFixed(3)} · {Math.round(candidate.confidence * 100)}%</span></p>)}</div><div><h3>Eventos consolidados · {result.chordEvents.length}</h3><div className="harmonic-debug-events">{result.chordEvents.map((event) => <button key={event.id} onClick={() => selectTime(event.startMs)}><strong>{event.chord}</strong><span>{(event.startMs / 1000).toFixed(2)}–{(event.endMs / 1000).toFixed(2)} s · {Math.round(event.confidence * 100)}% · {event.needsReview ? 'revisar' : 'estável'}</span></button>)}</div></div></div>
    <button className="button-quiet" onClick={() => downloadJson('cifrai-harmony-lab.json', result)}>Exportar análise harmônica JSON</button>
  </section>
}
