import { MelodyTracker } from '../music/melodyTracker'
import { detectKey } from '../music/keyDetector'
import type { AnalysisListener, AnalysisSnapshot, EngineStatus } from '../types/audio'
import type { AudioDiagnostics, KeyEstimate, MusicalPitch } from '../types/music'
import type { PitchDetector } from './PitchDetector'
import { calculateRms } from './noiseGate'
import { PitchStabilizer } from './pitchStabilizer'
import {
  loadPitchWorkletModule,
  PITCH_WORKLET_PROCESSOR_NAME,
  reportWorkletFailure,
  WorkletStartupError,
  type WorkletStartupStage,
} from './workletLoader'
import { YinPitchDetector } from './yinPitchDetector'
import type { CaptureProcessing, VocalCaptureProfile } from '../types/churchVocal'
import { processingSettings, vocalCaptureConstraints, VOCAL_CAPTURE_PROFILES } from './vocalCaptureProfiles'
import { VocalSignalMonitor } from './vocalSignalMonitor'

export const AUDIO_FRAME_SIZE = 4096
export const AUDIO_HOP_SIZE = 2048
const EMPTY_KEY: KeyEstimate = {
  status: 'insufficient', primary: null, alternatives: [], evidenceMs: 0, noteCount: 0,
}

const emptyDiagnostics = (): AudioDiagnostics => ({
  sampleRate: 0,
  frameSize: AUDIO_FRAME_SIZE,
  hopSize: AUDIO_HOP_SIZE,
  nominalBufferSize: 0,
  pitchUpdateMs: 0,
  uiUpdateHz: 0,
  inputLatencyMs: null,
  outputLatencyMs: null,
  audioContextState: 'unavailable',
  workletModuleUrl: null,
  workletHttpStatus: null,
  workletContentType: null,
  workletReady: false,
  workletFramesReceived: 0,
  samplesProcessed: 0,
  framesProcessed: 0,
  averageProcessingMs: 0,
  maxProcessingMs: 0,
  averagePitchIntervalMs: 0,
})

interface WorkletMessage {
  type: 'ready' | 'frame' | 'processor-error'
  processorName?: string
  frameSize?: number
  hopSize?: number
  frame?: Float32Array
  frameNumber?: number
  quantumSize?: number
  message?: string
  stack?: string
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, createError: () => Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(createError()), timeoutMs)
    promise.then(
      (value) => {
        window.clearTimeout(timeout)
        resolve(value)
      },
      (error: unknown) => {
        window.clearTimeout(timeout)
        reject(error)
      },
    )
  })
}

function humanizeMicrophoneError(error: unknown): string {
  if (!(error instanceof DOMException)) return error instanceof Error ? error.message : 'Falha desconhecida ao abrir o microfone.'
  if (error.name === 'NotAllowedError') return 'Acesso ao microfone negado. Autorize nas configurações do navegador e tente novamente.'
  if (error.name === 'NotFoundError') return 'Nenhum microfone foi encontrado neste dispositivo.'
  if (error.name === 'NotReadableError') return 'O microfone está ocupado ou indisponível para o navegador.'
  return `${error.name}: ${error.message}`
}

export class AudioAnalysisEngine {
  private readonly detector: PitchDetector
  private readonly stabilizer = new PitchStabilizer()
  private readonly tracker = new MelodyTracker()
  private readonly listeners = new Set<AnalysisListener>()
  private context: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private worklet: AudioWorkletNode | null = null
  private silentGain: GainNode | null = null
  private status: EngineStatus = 'idle'
  private currentPitch: MusicalPitch | null = null
  private signalRms = 0
  private keyEstimate: KeyEstimate = EMPTY_KEY
  private diagnostics = emptyDiagnostics()
  private error: string | null = null
  private totalProcessingMs = 0
  private lastPitchAt = 0
  private totalPitchIntervalMs = 0
  private pitchIntervals = 0
  private lastEmitAt = 0
  private lastKeyAt = 0
  private readonly signalMonitor = new VocalSignalMonitor()
  private generation = 0
  private cancelStartup: (() => void) | null = null
  private captureStartedAt = 0
  // This clock belongs to the capture, not the resettable analysis diagnostics.
  private captureFramesProcessed = 0

  constructor(detector: PitchDetector = new YinPitchDetector()) {
    this.detector = detector
  }

  subscribe(listener: AnalysisListener): () => void {
    this.listeners.add(listener)
    listener(this.snapshot())
    return () => this.listeners.delete(listener)
  }

  getSnapshot(): AnalysisSnapshot {
    return this.snapshot()
  }

  getDetectorName(): string {
    return this.detector.name
  }

  async start(profile: VocalCaptureProfile = 'VOICE_RAW', overrides: Partial<CaptureProcessing> = {}): Promise<void> {
    if (this.status === 'listening' || this.status === 'requesting') return
    this.error = null
    this.status = 'requesting'
    const generation = ++this.generation
    const assertActive = () => { if (generation !== this.generation) throw new DOMException('Captura cancelada.', 'AbortError') }
    this.emit(true)

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.status = 'error'
      this.error = 'O microfone exige HTTPS. Em desenvolvimento, localhost também é aceito; um IP local via HTTP não é.'
      this.emit(true)
      return
    }

    try {
      this.context = new AudioContext({ latencyHint: 'interactive' })
      await this.context.resume()
      assertActive()
      const { moduleUrl, inspection } = await loadPitchWorkletModule(this.context, window.location.href)
      assertActive()
      const stream = await navigator.mediaDevices.getUserMedia(vocalCaptureConstraints(profile, overrides))
      if (generation !== this.generation) { stream.getTracks().forEach((track) => track.stop()); assertActive() }
      this.stream = stream

      const settings = this.stream.getAudioTracks()[0]?.getSettings() as (MediaTrackSettings & { latency?: number }) | undefined
      this.resetProcessingStatistics()
      this.diagnostics = {
        ...emptyDiagnostics(),
        sampleRate: this.context.sampleRate,
        pitchUpdateMs: (AUDIO_HOP_SIZE / this.context.sampleRate) * 1000,
        inputLatencyMs: typeof settings?.latency === 'number' ? settings.latency * 1000 : null,
        outputLatencyMs: this.context.baseLatency * 1000,
        audioContextState: this.context.state,
        workletModuleUrl: moduleUrl,
        workletHttpStatus: inspection.httpStatus,
        workletContentType: inspection.contentType,
        vocalCapture: { profile, requested: { ...VOCAL_CAPTURE_PROFILES[profile], ...overrides }, actual: processingSettings(settings ?? {}), supported: processingSettings(navigator.mediaDevices.getSupportedConstraints?.() ?? {}) },
      }

      this.source = this.context.createMediaStreamSource(this.stream)
      try {
        this.worklet = new AudioWorkletNode(this.context, PITCH_WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          processorOptions: { frameSize: AUDIO_FRAME_SIZE, hopSize: AUDIO_HOP_SIZE },
        })
      } catch (error) {
        reportWorkletFailure(error, 'create-node', moduleUrl, this.context, inspection)
        throw new WorkletStartupError(
          'create-node',
          `AudioWorkletNode não pôde ser criado para o processor "${PITCH_WORKLET_PROCESSOR_NAME}": ${error instanceof Error ? error.message : String(error)}`,
          inspection,
          error,
        )
      }

      let resolveReady!: () => void
      let rejectReady!: (reason: unknown) => void
      let resolveFirstFrame!: () => void
      let rejectFirstFrame!: (reason: unknown) => void
      const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
      const firstFrame = new Promise<void>((resolve, reject) => { resolveFirstFrame = resolve; rejectFirstFrame = reject })
      void ready.catch(() => undefined); void firstFrame.catch(() => undefined)
      this.cancelStartup = () => { const error = new DOMException('Captura cancelada.', 'AbortError'); rejectReady(error); rejectFirstFrame(error) }
      let processorFailure: Error | null = null
      const failProcessor = (error: Error) => {
        if (generation !== this.generation || processorFailure) return
        processorFailure = error
        rejectReady(error); rejectFirstFrame(error)
        if (this.status === 'listening') {
          reportWorkletFailure(error, 'first-frame', moduleUrl, this.context!, inspection)
          this.status = 'error'; this.error = error.message
          void this.teardown().catch((reason: unknown) => console.error('Falha ao encerrar contexto vocal', reason)).finally(() => this.emit(true))
        }
      }

      this.worklet.port.onmessage = (event: MessageEvent<WorkletMessage>) => {
        if (generation !== this.generation || processorFailure) return
        if (!event.data || typeof event.data !== 'object') return
        if (event.data.type === 'ready') {
          if (event.data.processorName !== PITCH_WORKLET_PROCESSOR_NAME) {
            rejectReady(new WorkletStartupError(
              'processor-ready',
              `Processor registrado com nome inesperado: ${event.data.processorName ?? 'ausente'}.`,
              inspection,
            ))
            return
          }
          this.diagnostics.workletReady = true
          resolveReady()
          return
        }
        if (event.data.type === 'processor-error') {
          const processorError = new WorkletStartupError(
            'first-frame',
            `Exceção dentro do AudioWorkletProcessor: ${event.data.message ?? 'erro desconhecido'}${event.data.stack ? `\n${event.data.stack}` : ''}`,
            inspection,
          )
          failProcessor(processorError)
          return
        }
        if (event.data.type === 'frame') {
          const frame = event.data.frame
          if (!(frame instanceof Float32Array) || frame.length !== AUDIO_FRAME_SIZE || !frame.every(Number.isFinite)) {
            failProcessor(new WorkletStartupError('first-frame', 'O AudioWorklet enviou um frame inválido: são exigidas 4096 amostras Float32 finitas.', inspection))
            return
          }
          try {
            this.diagnostics.workletFramesReceived += 1
            this.processFrame(frame, event.data.quantumSize ?? 0)
            // A received payload is not a successful startup until processing succeeds.
            resolveFirstFrame()
          } catch (reason) { failProcessor(reason instanceof Error ? reason : new Error(String(reason))) }
        }
      }
      this.worklet.onprocessorerror = () => {
        const processorError = new WorkletStartupError(
          'first-frame',
          'O navegador disparou processorerror durante a execução do AudioWorkletProcessor.',
          inspection,
        )
        failProcessor(processorError)
      }
      this.silentGain = this.context.createGain()
      this.silentGain.gain.value = 0
      this.captureStartedAt = performance.now()
      this.captureFramesProcessed = 0
      this.signalMonitor.reset()
      this.stream.getTracks().forEach((track) => { track.onended = () => failProcessor(new Error('Microfone desconectado.')) })
      this.source.connect(this.worklet).connect(this.silentGain).connect(this.context.destination)

      try {
        await Promise.all([withTimeout(ready, 2_000, () => new WorkletStartupError(
          'processor-ready',
          `O processor "${PITCH_WORKLET_PROCESSOR_NAME}" não confirmou sua inicialização em 2000 ms.`,
          inspection,
        )), withTimeout(firstFrame, 2_500, () => new WorkletStartupError(
          'first-frame',
          'O AudioWorkletNode foi criado, mas nenhum frame de áudio chegou em 2500 ms.',
          inspection,
        ))])
        assertActive()
        if (processorFailure) throw processorFailure
      } catch (error) {
        const stage: WorkletStartupStage = error instanceof WorkletStartupError ? error.stage : 'first-frame'
        if (this.context) reportWorkletFailure(error, stage, moduleUrl, this.context, inspection)
        throw error
      }
      console.info('[AudioWorklet] Fluxo confirmado', {
        processorName: PITCH_WORKLET_PROCESSOR_NAME,
        moduleUrl,
        workletReady: this.diagnostics.workletReady,
        framesReceived: this.diagnostics.workletFramesReceived,
        audioContextState: this.context.state,
      })
      this.status = 'listening'
      this.cancelStartup = null
      this.emit(true)
    } catch (error) {
      if (generation !== this.generation) return
      await this.teardown()
      this.diagnostics.audioContextState = 'unavailable'
      this.status = 'error'
      this.error = humanizeMicrophoneError(error)
      this.emit(true)
    }
  }

  async stop(): Promise<void> {
    this.generation += 1
    this.cancelStartup?.(); this.cancelStartup = null
    const now = performance.now()
    this.tracker.flush(now)
    this.currentPitch = null
    await this.teardown()
    this.signalRms = 0
    this.diagnostics.audioContextState = 'unavailable'
    this.status = 'idle'
    this.emit(true)
  }

  resetAnalysis(): void {
    this.signalMonitor.reset()
    this.stabilizer.reset()
    this.tracker.reset()
    this.currentPitch = null
    this.signalRms = 0
    this.keyEstimate = EMPTY_KEY
    this.resetProcessingStatistics()
    this.diagnostics = {
      ...this.diagnostics,
      vocalSignal: undefined,
      samplesProcessed: 0,
      framesProcessed: 0,
      averageProcessingMs: 0,
      maxProcessingMs: 0,
      averagePitchIntervalMs: 0,
      uiUpdateHz: 0,
      audioContextState: this.context?.state ?? 'unavailable',
    }
    this.emit(true)
  }

  private processFrame(frame: Float32Array, quantumSize: number): void {
    if (!this.context || (this.status !== 'listening' && this.status !== 'requesting')) return
    const timestamp = this.captureStartedAt + this.captureFramesProcessed * AUDIO_HOP_SIZE / this.context.sampleRate * 1000
    this.captureFramesProcessed += 1
    const startedAt = performance.now()
    this.signalRms = calculateRms(frame)
    const raw = this.detector.detect(frame, this.context.sampleRate, timestamp)
    this.currentPitch = this.stabilizer.update(raw)
    const vocalSignal = this.signalMonitor.inspect(frame, raw, this.currentPitch)
    const trackedPitch = this.currentPitch?.stable ? this.currentPitch : null
    const completed = this.tracker.update(trackedPitch, timestamp)
    if (completed || timestamp - this.lastKeyAt > 400) {
      this.keyEstimate = detectKey(this.tracker.getHistory(true))
      this.lastKeyAt = timestamp
    }

    const processingMs = performance.now() - startedAt
    this.totalProcessingMs += processingMs
    const framesProcessed = this.diagnostics.framesProcessed + 1
    if (this.lastPitchAt > 0) {
      this.totalPitchIntervalMs += timestamp - this.lastPitchAt
      this.pitchIntervals += 1
    }
    this.lastPitchAt = timestamp
    this.diagnostics = {
      ...this.diagnostics,
      vocalSignal,
      nominalBufferSize: quantumSize,
      samplesProcessed: this.diagnostics.samplesProcessed + AUDIO_HOP_SIZE,
      framesProcessed,
      averageProcessingMs: this.totalProcessingMs / framesProcessed,
      maxProcessingMs: Math.max(this.diagnostics.maxProcessingMs, processingMs),
      averagePitchIntervalMs: this.pitchIntervals > 0 ? this.totalPitchIntervalMs / this.pitchIntervals : 0,
      audioContextState: this.context.state,
    }
    this.emit()
  }

  private resetProcessingStatistics(): void {
    this.totalProcessingMs = 0
    this.totalPitchIntervalMs = 0
    this.pitchIntervals = 0
    this.lastPitchAt = 0
    this.lastKeyAt = 0
  }

  private snapshot(): AnalysisSnapshot {
    return {
      status: this.status,
      currentPitch: this.currentPitch,
      signalRms: this.signalRms,
      signalSufficient: this.signalRms >= 0.008 && (this.currentPitch?.confidence ?? 0) >= 0.72,
      recentNotes: this.tracker.getHistory(true),
      keyEstimate: this.keyEstimate,
      diagnostics: this.diagnostics,
      rejectedMelodyEvents: this.tracker.getRejectedEvents(),
      error: this.error,
    }
  }

  private emit(force = false): void {
    const now = performance.now()
    if (!force && now - this.lastEmitAt < 32) return
    const interval = now - this.lastEmitAt
    this.lastEmitAt = now
    if (interval > 0 && this.diagnostics.framesProcessed > 0) {
      this.diagnostics.uiUpdateHz = 1000 / interval
    }
    const snapshot = this.snapshot()
    this.listeners.forEach((listener) => listener(snapshot))
  }

  private async teardown(): Promise<void> {
    if (this.worklet) { this.worklet.port.onmessage = null; this.worklet.onprocessorerror = null; this.worklet.port.close() }
    this.source?.disconnect()
    this.worklet?.disconnect()
    this.silentGain?.disconnect()
    this.stream?.getTracks().forEach((track) => { track.onended = null; track.stop() })
    const context = this.context
    this.context = null
    this.stream = null
    this.source = null
    this.worklet = null
    this.silentGain = null
    if (context && context.state !== 'closed') await context.close()
  }
}
