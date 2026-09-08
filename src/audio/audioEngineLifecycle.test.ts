import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUDIO_FRAME_SIZE, AUDIO_HOP_SIZE, AudioAnalysisEngine } from './audioEngine'

vi.mock('./workletLoader', () => ({
  PITCH_WORKLET_PROCESSOR_NAME: 'pitch-frame-processor',
  loadPitchWorkletModule: vi.fn(async () => ({ moduleUrl: 'http://localhost/assets/processor.js', inspection: { httpStatus: 200, contentType: 'text/javascript' } })),
  reportWorkletFailure: vi.fn(),
  WorkletStartupError: class extends Error {
    constructor(_stage: string, message: string) { super(message) }
  },
}))
class Node {
  connect(node: Node) { return node }
  disconnect = vi.fn()
}
class Worklet extends Node {
  static instances: Worklet[] = []
  port = { onmessage: null as ((event: unknown) => void) | null, close: vi.fn() }
  onprocessorerror: (() => void) | null = null
  constructor() { super(); Worklet.instances.push(this) }
  emit(data: unknown) { this.port.onmessage?.({ data }) }
}
class Context {
  static instances: Context[] = []
  state = 'running'
  sampleRate = 48000
  baseLatency = .01
  destination = new Node()
  resume = vi.fn(async () => undefined)
  close = vi.fn(async () => { this.state = 'closed' })
  createMediaStreamSource() { return new Node() }
  createGain() { return Object.assign(new Node(), { gain: { value: 1 } }) }
  constructor() { Context.instances.push(this) }
}
const track = { stop: vi.fn(), onended: null as (() => void) | null, getSettings: () => ({ echoCancellation: false }) }
const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
const getUserMedia = vi.fn(async () => stream)
beforeEach(() => {
  Worklet.instances = []; Context.instances = []; track.stop.mockClear(); track.onended = null
  getUserMedia.mockReset().mockResolvedValue(stream)
  vi.stubGlobal('window', { isSecureContext: true, location: { href: 'http://localhost/listen' }, setTimeout, clearTimeout })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, getSupportedConstraints: () => ({ echoCancellation: true }) } })
  vi.stubGlobal('AudioContext', Context); vi.stubGlobal('AudioWorkletNode', Worklet)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('captura vocal — configuração e cancelamento', () => {
  it('limpar a análise durante captura não reinicia nem faz regredir o relógio das amostras', async () => {
    const detect = vi.fn(() => null)
    const engine = new AudioAnalysisEngine({ name: 'timestamp-test', detect })
    const started = engine.start()
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    const node = Worklet.instances[0]!
    node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
    for (let index = 0; index < 6; index += 1) node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
    await started
    engine.resetAnalysis()
    expect(engine.getSnapshot().diagnostics.framesProcessed).toBe(0)
    expect(engine.getSnapshot().diagnostics.vocalSignal).toBeUndefined()
    for (let index = 0; index < 3; index += 1) node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
    const timestamps = detect.mock.calls.map((args) => (args as unknown as [Float32Array, number, number])[2])
    expect(timestamps).toHaveLength(9)
    for (let index = 1; index < timestamps.length; index += 1) {
      expect(timestamps[index]! - timestamps[index - 1]!).toBeCloseTo(AUDIO_HOP_SIZE / 48000 * 1000, 7)
    }
    expect(engine.getSnapshot().diagnostics).toMatchObject({ framesProcessed: 3, workletFramesReceived: 9 })
    await engine.stop()
  })

  it('reiniciar captura zera acumuladores de processamento junto com seus denominadores', async () => {
    let now = 100
    vi.spyOn(performance, 'now').mockImplementation(() => { now += 2; return now })
    const engine = new AudioAnalysisEngine({ name: 'metrics-test', detect: () => null })
    for (let capture = 0; capture < 2; capture += 1) {
      const started = engine.start()
      await vi.waitFor(() => expect(Worklet.instances).toHaveLength(capture + 1))
      const node = Worklet.instances[capture]!
      node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
      node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
      await started
      expect(engine.getSnapshot().diagnostics).toMatchObject({ framesProcessed: 1, averageProcessingMs: 2, averagePitchIntervalMs: 0 })
      node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
      expect(engine.getSnapshot().diagnostics.averageProcessingMs).toBe(2)
      await engine.stop()
    }
  })

  it.each([
    { label: 'ausente', frame: undefined },
    { label: 'tipo incorreto', frame: new Float64Array(AUDIO_FRAME_SIZE) },
    { label: 'tamanho incorreto', frame: new Float32Array(3) },
    { label: 'NaN', frame: new Float32Array(AUDIO_FRAME_SIZE).fill(Number.NaN) },
    { label: 'Infinity', frame: new Float32Array(AUDIO_FRAME_SIZE).fill(Number.POSITIVE_INFINITY) },
  ])('não confirma startup com frame $label', async ({ frame }) => {
    const engine = new AudioAnalysisEngine()
    const statuses: string[] = []
    engine.subscribe((snapshot) => statuses.push(snapshot.status))
    const started = engine.start()
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    const node = Worklet.instances[0]!
    node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
    node.emit({ type: 'frame', frame })
    await started
    expect(engine.getSnapshot()).toMatchObject({ status: 'error', diagnostics: { framesProcessed: 0, workletFramesReceived: 0 } })
    expect(engine.getSnapshot().error).toContain('frame inválido')
    expect(statuses).not.toContain('listening')
    expect(track.stop).toHaveBeenCalledOnce()
  })

  it('não confirma startup se o primeiro processamento lançar uma exceção', async () => {
    const engine = new AudioAnalysisEngine({ name: 'throws', detect: () => { throw new Error('Falha de teste no detector') } })
    const started = engine.start()
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    const node = Worklet.instances[0]!
    node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
    node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
    await started
    expect(engine.getSnapshot()).toMatchObject({ status: 'error', error: 'Falha de teste no detector', diagnostics: { framesProcessed: 0 } })
    expect(track.stop).toHaveBeenCalledOnce()
  })

  it('erro entre o handshake e a continuação assíncrona também impede listening', async () => {
    const engine = new AudioAnalysisEngine({ name: 'handshake-test', detect: () => null })
    const started = engine.start()
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    const node = Worklet.instances[0]!
    node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
    node.emit({ type: 'frame', frame: new Float32Array(AUDIO_FRAME_SIZE) })
    node.onprocessorerror?.()
    await started
    expect(engine.getSnapshot().status).toBe('error')
    expect(track.stop).toHaveBeenCalledOnce()
  })

  it('registra settings efetivos desconhecidos como ausentes, recebe frame e reporta erro posterior', async () => {
    const engine = new AudioAnalysisEngine()
    const started = engine.start('CHURCH_VOCAL', { noiseSuppression: true })
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    const node = Worklet.instances[0]!
    node.emit({ type: 'ready', processorName: 'pitch-frame-processor' })
    node.emit({ type: 'frame', frame: new Float32Array(4096) })
    await started
    expect(engine.getSnapshot()).toMatchObject({ status: 'listening', diagnostics: { workletFramesReceived: 1, vocalCapture: { profile: 'CHURCH_VOCAL', requested: { noiseSuppression: true }, actual: { echoCancellation: false } } } })
    expect(engine.getSnapshot().diagnostics.vocalCapture?.actual.noiseSuppression).toBeUndefined()
    node.onprocessorerror?.()
    await vi.waitFor(() => expect(engine.getSnapshot().status).toBe('error'))
    expect(track.stop).toHaveBeenCalledOnce()
    expect(node.port.close).toHaveBeenCalledOnce()
  })
  it('sair durante permissão pendente fecha o stream recebido tardiamente', async () => {
    let grant!: (value: typeof stream) => void
    getUserMedia.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve }))
    const engine = new AudioAnalysisEngine()
    const started = engine.start()
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    await engine.stop(); grant(stream); await started
    expect(engine.getSnapshot().status).toBe('idle')
    expect(track.stop).toHaveBeenCalledOnce()
    expect(Worklet.instances).toHaveLength(0)
  })
  it('cancelar durante handshake não deixa promessa sem tratamento nem captura ativa', async () => {
    const engine = new AudioAnalysisEngine()
    const started = engine.start()
    await vi.waitFor(() => expect(Worklet.instances).toHaveLength(1))
    await engine.stop(); await started
    expect(engine.getSnapshot().status).toBe('idle')
    expect(Context.instances[0]!.state).toBe('closed')
  })
})
