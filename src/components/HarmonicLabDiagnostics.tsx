import type { HarmonicAnalysisResult } from '../types/harmonicAnalysis'

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function FeatureBars({ label, values }: { label: string; values: number[] }) {
  const maximum = Math.max(...values, 1e-9)
  return <div className="feature-bars"><strong>{label}</strong><div>{values.map((value, index) => <span key={index} title={`${NOTES[index] ?? index}: ${value.toFixed(3)}`}><i style={{ height: `${value / maximum * 100}%` }} /><small>{NOTES[index] ?? index}</small></span>)}</div></div>
}

export function HarmonicLabDiagnostics({ result }: { result: HarmonicAnalysisResult }) {
  const audible = result.frames.find((frame) => frame.rms >= .004) ?? result.frames[0]
  const sampledFrames = result.frames.filter((_, index) => index % Math.max(1, Math.ceil(result.frames.length / 100)) === 0)
  return <section className="panel harmonic-lab">
    <div className="section-heading"><div><p className="eyebrow">Harmony DSP</p><h2>Espectro, chroma, baixo e decisões</h2></div><span>{result.engine}</span></div>
    <div className="spectrogram" role="img" aria-label="Espectrograma logarítmico por frame">{sampledFrames.map((frame, column) => frame.spectrum.map((value, band) => <i key={`${column}-${band}`} style={{ left: `${column / Math.max(1, sampledFrames.length) * 100}%`, bottom: `${band / 48 * 100}%`, width: `${100 / Math.max(1, sampledFrames.length) + .2}%`, height: `${100 / 48 + .2}%`, opacity: Math.min(1, value * 2.8) }} />))}</div>
    {audible && <div className="harmonic-features"><FeatureBars label="Chroma" values={audible.chroma} /><FeatureBars label="HPCP" values={audible.hpcp} /><FeatureBars label="Baixo" values={audible.bassChroma} /></div>}
    <div className="result-metrics"><div><span>Tonalidade</span><strong>{result.key.primary?.label ?? result.key.ambiguityLabel ?? 'insuficiente'}</strong></div><div><span>BPM</span><strong>{result.beat.bpm ?? 'incerto'}</strong></div><div><span>Eventos consolidados</span><strong>{result.chordEvents.length}</strong></div><div><span>P95 / frame</span><strong>{result.metrics.p95FrameProcessingMs.toFixed(2)} ms</strong></div></div>
    <div className="harmonic-debug-grid"><div><h3>Candidatos</h3>{audible?.candidates.slice(0, 6).map((candidate) => <p key={candidate.chord}><strong>{candidate.chord}</strong><span>{candidate.score.toFixed(3)} · {Math.round(candidate.confidence * 100)}%</span></p>)}</div><div><h3>Timeline consolidada</h3>{result.chordEvents.slice(0, 16).map((event) => <p key={event.id}><strong>{event.chord}</strong><span>{(event.startMs / 1000).toFixed(2)}–{(event.endMs / 1000).toFixed(2)}s · {event.needsReview ? 'revisar' : 'estável'}</span></p>)}</div></div>
  </section>
}
