import type { AudioDiagnostics } from '../types/music'

const metric = (value: number, unit: string, digits = 1) => value > 0 ? `${value.toFixed(digits)} ${unit}` : '—'

export function DebugPanel({ diagnostics, detectorName }: { diagnostics: AudioDiagnostics; detectorName: string }) {
  return (
    <details className="debug-panel panel">
      <summary>Debug <span>Métricas reais do dispositivo</span></summary>
      <dl className="debug-grid">
        <div><dt>Detector</dt><dd>{detectorName}</dd></div>
        <div><dt>Sample rate</dt><dd>{diagnostics.sampleRate ? `${diagnostics.sampleRate} Hz` : '—'}</dd></div>
        <div><dt>Quantum do worklet</dt><dd>{diagnostics.nominalBufferSize ? `${diagnostics.nominalBufferSize} samples` : '—'}</dd></div>
        <div><dt>Janela / hop</dt><dd>{diagnostics.frameSize} / {diagnostics.hopSize}</dd></div>
        <div><dt>Pitch update nominal</dt><dd>{metric(diagnostics.pitchUpdateMs, 'ms')}</dd></div>
        <div><dt>Pitch update medido</dt><dd>{metric(diagnostics.averagePitchIntervalMs, 'ms')}</dd></div>
        <div><dt>Processamento médio</dt><dd>{metric(diagnostics.averageProcessingMs, 'ms', 2)}</dd></div>
        <div><dt>Processamento máximo</dt><dd>{metric(diagnostics.maxProcessingMs, 'ms', 2)}</dd></div>
        <div><dt>UI update</dt><dd>{metric(diagnostics.uiUpdateHz, 'Hz')}</dd></div>
        <div><dt>Latência de entrada</dt><dd>{diagnostics.inputLatencyMs === null ? 'não exposta' : metric(diagnostics.inputLatencyMs, 'ms')}</dd></div>
        <div><dt>Base latency</dt><dd>{diagnostics.outputLatencyMs === null ? 'não exposta' : metric(diagnostics.outputLatencyMs, 'ms')}</dd></div>
        <div><dt>AudioContext</dt><dd>{diagnostics.audioContextState}</dd></div>
        <div><dt>Worklet HTTP / MIME</dt><dd>{diagnostics.workletHttpStatus ?? '—'} · {diagnostics.workletContentType ?? '—'}</dd></div>
        <div><dt>Worklet registrado</dt><dd>{diagnostics.workletReady ? 'sim' : 'não'}</dd></div>
        <div><dt>Frames do worklet</dt><dd>{diagnostics.workletFramesReceived}</dd></div>
        <div className="debug-wide"><dt>URL final do worklet</dt><dd>{diagnostics.workletModuleUrl ?? '—'}</dd></div>
      </dl>
      <p className="debug-note">A janela representa {(diagnostics.frameSize / Math.max(1, diagnostics.sampleRate) * 1000).toFixed(1)} ms de áudio. Latência acústica e do hardware pode não ser exposta pelo navegador.</p>
    </details>
  )
}
