import { ChromaExtractor } from '../music/harmonic/chromaExtractor'
import { rankChordCandidates } from '../music/harmonic/chordVocabulary'
import type { ChordCandidate } from '../types/harmonicAnalysis'
import { AUDIO_FRAME_SIZE, AUDIO_HOP_SIZE } from './audioEngine'
import { loadPitchWorkletModule, PITCH_WORKLET_PROCESSOR_NAME, reportWorkletFailure, WorkletStartupError } from './workletLoader'

interface WorkletMessage {
  type: 'ready' | 'frame' | 'processor-error'
  processorName?: string
  frame?: Float32Array
  message?: string
  stack?: string
}

export interface HarmonicCaptureUpdate {
  framesReceived: number
  elapsedMs: number
  currentChord: ChordCandidate | null
  rms: number
}

function timeout<T>(promise: Promise<T>, milliseconds: number, error: () => Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(error()), milliseconds)
    promise.then((value) => { window.clearTimeout(timer); resolve(value) }, (reason) => { window.clearTimeout(timer); reject(reason) })
  })
}

export class HarmonicMicrophoneCapture {
  private context: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private worklet: AudioWorkletNode | null = null
  private gain: GainNode | null = null
  private chunks: Float32Array[] = []
  private framesReceived = 0
  private startedAt = 0
  private sampleRate = 0

  constructor(private readonly onUpdate: (update: HarmonicCaptureUpdate) => void) {}

  async start(): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('O microfone exige HTTPS; localhost também é aceito em desenvolvimento.')
    const extractor = new ChromaExtractor(AUDIO_FRAME_SIZE)
    try {
      this.context = new AudioContext({ latencyHint: 'interactive' })
      await this.context.resume()
      const { moduleUrl, inspection } = await loadPitchWorkletModule(this.context, window.location.href)
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 }, echoCancellation: { ideal: false }, autoGainControl: { ideal: false }, noiseSuppression: { ideal: false } }, video: false })
      this.sampleRate = this.context.sampleRate
      this.source = this.context.createMediaStreamSource(this.stream)
      try {
        this.worklet = new AudioWorkletNode(this.context, PITCH_WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
          processorOptions: { frameSize: AUDIO_FRAME_SIZE, hopSize: AUDIO_HOP_SIZE },
        })
      } catch (error) {
        reportWorkletFailure(error, 'create-node', moduleUrl, this.context, inspection)
        throw error
      }
      let resolveReady!: () => void
      let resolveFrame!: () => void
      let rejectReady!: (error: unknown) => void
      let rejectFrame!: (error: unknown) => void
      const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
      const firstFrame = new Promise<void>((resolve, reject) => { resolveFrame = resolve; rejectFrame = reject })
      this.worklet.port.onmessage = (event: MessageEvent<WorkletMessage>) => {
        if (event.data.type === 'ready') {
          if (event.data.processorName === PITCH_WORKLET_PROCESSOR_NAME) resolveReady()
          else rejectReady(new Error(`Processor inesperado: ${event.data.processorName ?? 'ausente'}`))
          return
        }
        if (event.data.type === 'processor-error') {
          const error = new Error(`${event.data.message ?? 'Erro no processor'}${event.data.stack ? `\n${event.data.stack}` : ''}`)
          rejectReady(error); rejectFrame(error)
          return
        }
        if (event.data.type !== 'frame' || !event.data.frame) return
        this.framesReceived += 1
        resolveFrame()
        const frame = event.data.frame
        this.chunks.push(this.framesReceived === 1 ? frame : frame.slice(frame.length - AUDIO_HOP_SIZE))
        const features = extractor.extract(frame, this.sampleRate)
        const currentChord = rankChordCandidates(features.chroma, features.bassChroma, null, false, features.rms)[0] ?? null
        this.onUpdate({ framesReceived: this.framesReceived, elapsedMs: performance.now() - this.startedAt, currentChord, rms: features.rms })
      }
      this.worklet.onprocessorerror = () => { const error = new Error('O navegador reportou processorerror no AudioWorklet.'); rejectReady(error); rejectFrame(error) }
      this.gain = this.context.createGain()
      this.gain.gain.value = 0
      this.source.connect(this.worklet).connect(this.gain).connect(this.context.destination)
      this.startedAt = performance.now()
      try {
        await timeout(ready, 2_000, () => new WorkletStartupError('processor-ready', 'O processor não confirmou inicialização.', inspection))
        await timeout(firstFrame, 2_500, () => new WorkletStartupError('first-frame', 'Nenhum frame chegou do AudioWorklet.', inspection))
      } catch (error) {
        reportWorkletFailure(error, error instanceof WorkletStartupError ? error.stage : 'first-frame', moduleUrl, this.context, inspection)
        throw error
      }
      console.info('[HarmonicCapture] Fluxo confirmado', { moduleUrl, processorName: PITCH_WORKLET_PROCESSOR_NAME, framesReceived: this.framesReceived, audioContextState: this.context.state })
    } catch (error) {
      await this.cleanup()
      throw error
    }
  }

  async stop(): Promise<{ samples: Float32Array; sampleRate: number }> {
    const length = this.chunks.reduce((sum, chunk) => sum + chunk.length, 0)
    const samples = new Float32Array(length)
    let offset = 0
    for (const chunk of this.chunks) { samples.set(chunk, offset); offset += chunk.length }
    const sampleRate = this.sampleRate
    await this.cleanup()
    return { samples, sampleRate }
  }

  async cancel(): Promise<void> { await this.cleanup() }

  private async cleanup(): Promise<void> {
    this.worklet?.disconnect(); this.source?.disconnect(); this.gain?.disconnect()
    this.worklet = null; this.source = null; this.gain = null
    this.stream?.getTracks().forEach((track) => track.stop()); this.stream = null
    if (this.context && this.context.state !== 'closed') await this.context.close()
    this.context = null
  }
}
