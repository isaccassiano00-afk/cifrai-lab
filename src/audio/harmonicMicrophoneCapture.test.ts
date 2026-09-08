import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HarmonicMicrophoneCapture } from './harmonicMicrophoneCapture'
import { PITCH_WORKLET_PROCESSOR_NAME } from './workletLoader'
import { HARMONIC_SAMPLE_RATE } from '../music/harmonic/harmonicSampleRate'

vi.mock('./workletLoader', () => ({
  PITCH_WORKLET_PROCESSOR_NAME: 'pitch-frame-processor',
  loadPitchWorkletModule: vi.fn(async () => ({ moduleUrl: 'http://localhost/assets/processor.js', inspection: {} })),
  reportWorkletFailure: vi.fn(),
  WorkletStartupError: class extends Error {},
}))

class FakeNode {
  connect(node: FakeNode) { return node }
  disconnect = vi.fn()
}
class FakeWorklet extends FakeNode {
  static instances: FakeWorklet[] = []
  port = { onmessage: null as ((event: unknown) => void) | null, close: vi.fn() }
  onprocessorerror: (() => void) | null = null
  constructor() { super(); FakeWorklet.instances.push(this) }
  emit(data: unknown) { this.port.onmessage?.({ data }) }
}
class FakeContext {
  static instances: FakeContext[] = []
  static forcedSampleRate: number | null = null
  state = 'running'
  sampleRate: number
  destination = new FakeNode()
  resume = vi.fn(async () => undefined)
  close = vi.fn(async () => { this.state = 'closed' })
  createMediaStreamSource() { return new FakeNode() }
  createGain() { return Object.assign(new FakeNode(), { gain: { value: 1 } }) }
  constructor(readonly options: AudioContextOptions) {
    this.sampleRate = FakeContext.forcedSampleRate ?? options.sampleRate ?? 48000
    FakeContext.instances.push(this)
  }
}
const track = { stop: vi.fn(), onended: null as (() => void) | null }
const stream = { getTracks: () => [track] }
const getUserMedia = vi.fn(async () => stream)

beforeEach(() => {
  FakeContext.instances = []; FakeContext.forcedSampleRate = null; FakeWorklet.instances = []; track.stop.mockClear(); track.onended = null
  getUserMedia.mockReset().mockResolvedValue(stream)
  vi.stubGlobal('window', { isSecureContext: true, location: { href: 'http://localhost/decipher' }, setTimeout, clearTimeout })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('AudioContext', FakeContext); vi.stubGlobal('AudioWorkletNode', FakeWorklet)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function startCapture(capture: HarmonicMicrophoneCapture) {
  const started = capture.start()
  await vi.waitFor(() => expect(FakeWorklet.instances.length).toBeGreaterThan(0))
  const node = FakeWorklet.instances.at(-1)!
  node.emit({ type: 'ready', processorName: PITCH_WORKLET_PROCESSOR_NAME })
  node.emit({ type: 'frame', frame: new Float32Array(4096) })
  await started
  return node
}

describe('ciclo de vida do microfone harmônico', () => {
  it('confirma ready+frame e monta PCM sem duplicar janelas sobrepostas', async () => {
    const update = vi.fn()
    const capture = new HarmonicMicrophoneCapture(update)
    const node = await startCapture(capture)
    node.emit({ type: 'frame', frame: new Float32Array(4096).fill(0.1) })
    const result = await capture.stop()
    expect(result.samples).toHaveLength(6144)
    expect(result.sampleRate).toBe(HARMONIC_SAMPLE_RATE)
    expect(FakeContext.instances[0]!.options.sampleRate).toBe(HARMONIC_SAMPLE_RATE)
    expect(result.samples[4095]).toBe(0)
    expect(result.samples[4096]).toBeCloseTo(0.1)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ framesReceived: 1, chordEvents: [], key: expect.objectContaining({ status: 'insufficient' }) }))
    expect(track.stop).toHaveBeenCalledOnce()
    expect(node.port.onmessage).toBeNull()
    expect(node.port.close).toHaveBeenCalledOnce()
    expect(FakeContext.instances[0]!.state).toBe('closed')
  })

  it('falha claramente e fecha contexto que ignora a taxa canônica antes de pedir microfone', async () => {
    FakeContext.forcedSampleRate = 48000
    const capture = new HarmonicMicrophoneCapture(vi.fn())
    await expect(capture.start()).rejects.toThrow('exige 44100 Hz; o navegador disponibilizou 48000 Hz')
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(FakeWorklet.instances).toHaveLength(0)
    expect(FakeContext.instances[0]!.state).toBe('closed')
    // A failed attempt must not leave the capture in its active state.
    FakeContext.forcedSampleRate = null
    await startCapture(capture)
    await capture.cancel()
  })

  it('interrompe um stream que chega depois do cancelamento da permissão', async () => {
    let grant!: (value: typeof stream) => void
    getUserMedia.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve }))
    const capture = new HarmonicMicrophoneCapture(vi.fn())
    const started = capture.start()
    const rejected = expect(started).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    await capture.cancel()
    grant(stream)
    await rejected
    expect(track.stop).toHaveBeenCalledOnce()
    expect(FakeWorklet.instances).toHaveLength(0)
  })

  it('reporta processorerror após startup e libera todos os recursos', async () => {
    const onError = vi.fn()
    const capture = new HarmonicMicrophoneCapture(vi.fn(), onError)
    const node = await startCapture(capture)
    node.onprocessorerror?.()
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('processorerror') }))
    expect(track.stop).toHaveBeenCalledOnce()
    expect(node.port.onmessage).toBeNull()
    await capture.cancel()
  })

  it('rejeita processor incorreto sem promessa órfã', async () => {
    const capture = new HarmonicMicrophoneCapture(vi.fn())
    const started = capture.start()
    const rejected = expect(started).rejects.toThrow('Processor inesperado')
    await vi.waitFor(() => expect(FakeWorklet.instances).toHaveLength(1))
    FakeWorklet.instances[0]!.emit({ type: 'ready', processorName: 'wrong' })
    await rejected
    expect(track.stop).toHaveBeenCalledOnce()
  })

  it('limite encerra o dispositivo sem descartar o trecho já capturado', async () => {
    const onLimit = vi.fn()
    const capture = new HarmonicMicrophoneCapture(vi.fn(), vi.fn(), onLimit, 150)
    const node = await startCapture(capture)
    node.emit({ type: 'frame', frame: new Float32Array(4096) })
    node.emit({ type: 'frame', frame: new Float32Array(4096) })
    expect(onLimit).toHaveBeenCalledOnce()
    expect(track.stop).toHaveBeenCalledOnce()
    const result = await capture.stop()
    expect(result.samples).toHaveLength(6144)
  })
})
