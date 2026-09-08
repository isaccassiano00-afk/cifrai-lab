import { ProgressiveHarmonicAnalyzer } from '../music/harmonic/progressiveAnalyzer'
import { HARMONIC_SAMPLE_RATE } from '../music/harmonic/harmonicSampleRate'
import type { BeatEstimate, ChordCandidate, ChordEvent, PolyphonicKeyEstimate } from '../types/harmonicAnalysis'
import { loadPitchWorkletModule, PITCH_WORKLET_PROCESSOR_NAME, reportWorkletFailure, WorkletStartupError } from './workletLoader'

const FRAME_SIZE = 4096
const HOP_SIZE = 2048
export const MAX_HARMONIC_CAPTURE_MS = 5 * 60 * 1000
interface WorkletMessage { type: 'ready' | 'frame' | 'processor-error'; processorName?: string; frame?: Float32Array; message?: string; stack?: string }
export interface HarmonicCaptureUpdate {
  framesReceived: number
  elapsedMs: number
  currentChord: ChordCandidate | null
  rms: number
  key: PolyphonicKeyEstimate
  beat: BeatEstimate
  chordEvents: ChordEvent[]
  processingMs: number
  estimatedMemoryBytes: number
}

export class HarmonicMicrophoneCapture {
  private context: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private worklet: AudioWorkletNode | null = null
  private gain: GainNode | null = null
  private chunks: Float32Array[] = []
  private framesReceived = 0
  private sampleRate = 0
  private sampleCount = 0
  private generation = 0
  private active = false
  private rejectStartup: ((error: Error) => void) | null = null

  constructor(private readonly onUpdate: (update: HarmonicCaptureUpdate) => void, private readonly onError?: (error: Error) => void, private readonly onLimit?: () => void, private readonly maxDurationMs = MAX_HARMONIC_CAPTURE_MS) {}

  async start(): Promise<void> {
    if (this.active) throw new Error('Já existe uma captura harmônica em andamento.')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('O microfone exige HTTPS; localhost também é aceito em desenvolvimento.')
    const generation = ++this.generation
    this.active = true
    this.chunks = []; this.framesReceived = 0; this.sampleCount = 0
    const assertActive = () => { if (!this.active || generation !== this.generation) throw new DOMException('Captura cancelada.', 'AbortError') }
    try {
      const context = new AudioContext({ latencyHint: 'interactive', sampleRate: HARMONIC_SAMPLE_RATE })
      this.context = context
      if (context.sampleRate !== HARMONIC_SAMPLE_RATE) throw new Error(`A análise harmônica exige ${HARMONIC_SAMPLE_RATE} Hz; o navegador disponibilizou ${context.sampleRate} Hz. Use um arquivo de áudio ou um navegador compatível.`)
      await context.resume(); assertActive()
      const { moduleUrl, inspection } = await loadPitchWorkletModule(context, window.location.href)
      assertActive()
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 }, echoCancellation: { ideal: false }, autoGainControl: { ideal: false }, noiseSuppression: { ideal: false } }, video: false })
      // Permission dialogs may resolve after navigation/cancel; never retain that late stream.
      if (!this.active || generation !== this.generation) { stream.getTracks().forEach((track) => track.stop()); assertActive() }
      this.stream = stream
      this.sampleRate = context.sampleRate
      const analyzer = new ProgressiveHarmonicAnalyzer(this.sampleRate, FRAME_SIZE, HOP_SIZE)
      this.source = context.createMediaStreamSource(stream)
      try {
        this.worklet = new AudioWorkletNode(context, PITCH_WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
          processorOptions: { frameSize: FRAME_SIZE, hopSize: HOP_SIZE },
        })
      } catch (error) { reportWorkletFailure(error, 'create-node', moduleUrl, context, inspection); throw error }
      let ready = false
      let firstFrame = false
      let started = false
      let lastUpdateMs = -Infinity
      let resolveStartup!: () => void
      const startup = new Promise<void>((resolve, reject) => { resolveStartup = resolve; this.rejectStartup = reject })
      // Also handle rejection if graph creation throws before the awaited startup below.
      void startup.catch(() => undefined)
      const fail = (error: Error) => {
        if (!this.active || generation !== this.generation) return
        reportWorkletFailure(error, error instanceof WorkletStartupError ? error.stage : 'first-frame', moduleUrl, context, inspection)
        this.rejectStartup?.(error)
        if (started) { void this.cancel(); this.onError?.(error) }
      }
      const timer = window.setTimeout(() => fail(new WorkletStartupError(ready ? 'first-frame' : 'processor-ready', ready ? 'Nenhum frame chegou do AudioWorklet.' : 'O processor não confirmou inicialização.', inspection)), 2500)
      this.worklet.port.onmessage = (event: MessageEvent<WorkletMessage>) => {
        if (!this.active || generation !== this.generation) return
        try {
          if (event.data.type === 'ready') {
            if (event.data.processorName !== PITCH_WORKLET_PROCESSOR_NAME) throw new Error(`Processor inesperado: ${event.data.processorName ?? 'ausente'}`)
            ready = true
          } else if (event.data.type === 'processor-error') {
            throw new Error(`${event.data.message ?? 'Erro no processor'}${event.data.stack ? `\n${event.data.stack}` : ''}`)
          } else if (event.data.type === 'frame') {
            const frame = event.data.frame
            if (!(frame instanceof Float32Array) || frame.length !== FRAME_SIZE || !frame.every(Number.isFinite)) throw new Error('AudioWorklet retornou um frame inválido.')
            const chunk = this.framesReceived === 0 ? frame : frame.slice(FRAME_SIZE - HOP_SIZE)
            if ((this.sampleCount + chunk.length) / this.sampleRate * 1000 > this.maxDurationMs) {
              // Release devices but keep the valid take until the caller consumes stop().
              this.active = false
              void this.releaseDevices().catch((reason: unknown) => console.warn('Falha ao fechar o contexto após limite de captura', reason))
              this.onLimit?.()
              return
            }
            this.chunks.push(chunk); this.sampleCount += chunk.length; this.framesReceived += 1
            const update = analyzer.push(frame)
            if (update.elapsedMs - lastUpdateMs >= 250) {
              this.onUpdate({ ...update, framesReceived: this.framesReceived, chordEvents: analyzer.snapshotEvents(), estimatedMemoryBytes: update.estimatedMemoryBytes + this.sampleCount * 4 })
              lastUpdateMs = update.elapsedMs
            }
            firstFrame = true
          }
          if (ready && firstFrame) resolveStartup()
        } catch (error) { fail(error instanceof Error ? error : new Error(String(error))) }
      }
      this.worklet.onprocessorerror = () => fail(new Error('O navegador reportou processorerror no AudioWorklet.'))
      stream.getTracks().forEach((track) => { track.onended = () => fail(new Error('O dispositivo de microfone foi desconectado.')) })
      try {
        this.gain = context.createGain(); this.gain.gain.value = 0
        this.source.connect(this.worklet).connect(this.gain).connect(context.destination)
        await startup; assertActive(); started = true
      }
      finally { window.clearTimeout(timer); if (generation === this.generation) this.rejectStartup = null }
      console.info('[HarmonicCapture] Fluxo confirmado', { moduleUrl, processorName: PITCH_WORKLET_PROCESSOR_NAME, framesReceived: this.framesReceived, sampleRate: context.sampleRate, audioContextState: context.state })
    } catch (error) {
      if (generation === this.generation) await this.cancel()
      throw error
    }
  }

  async stop(): Promise<{ samples: Float32Array; sampleRate: number }> {
    const chunks = this.chunks
    const length = this.sampleCount
    const sampleRate = this.sampleRate
    await this.cancel()
    const samples = new Float32Array(length)
    let offset = 0
    for (const chunk of chunks) { samples.set(chunk, offset); offset += chunk.length }
    return { samples, sampleRate }
  }

  async cancel(): Promise<void> {
    this.active = false; this.generation += 1
    this.rejectStartup?.(new DOMException('Captura cancelada.', 'AbortError')); this.rejectStartup = null
    this.chunks = []; this.sampleCount = 0
    await this.releaseDevices()
  }

  private async releaseDevices(): Promise<void> {
    if (this.worklet) { this.worklet.port.onmessage = null; this.worklet.onprocessorerror = null; this.worklet.port.close(); this.worklet.disconnect() }
    this.source?.disconnect(); this.gain?.disconnect()
    this.worklet = null; this.source = null; this.gain = null
    this.stream?.getTracks().forEach((track) => { track.onended = null; track.stop() }); this.stream = null
    const context = this.context; this.context = null
    if (context && context.state !== 'closed') await context.close()
  }
}
