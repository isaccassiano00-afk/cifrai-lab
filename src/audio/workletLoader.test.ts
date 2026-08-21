import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  inspectWorkletModule,
  PITCH_WORKLET_PROCESSOR_NAME,
  reportWorkletFailure,
  resolvePitchWorkletModuleUrl,
  WorkletStartupError,
} from './workletLoader'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('asset do AudioWorklet', () => {
  it('é resolvido pelo Vite como URL e respeita a origem atual', () => {
    const resolved = resolvePitchWorkletModuleUrl('https://example.test/app/')
    expect(new URL(resolved).protocol).toMatch(/^(?:https?:|data:|blob:)$/)
    expect(resolved).not.toBe('/pitch-processor.js')
  })

  it('é autocontido, avalia sem exceção e registra o nome esperado', () => {
    const source = readFileSync(new URL('./worklets/pitchFrameProcessor.worklet.js', import.meta.url), 'utf8')
    expect(source).not.toMatch(/^\s*import\s/m)

    const messages: Array<Record<string, unknown>> = []
    let registeredName = ''
    let Processor: (new (options: object) => { process: (inputs: Float32Array[][]) => boolean }) | null = null
    class FakeAudioWorkletProcessor {
      port = { postMessage: (message: Record<string, unknown>) => messages.push(message) }
    }

    expect(() => runInNewContext(source, {
      AudioWorkletProcessor: FakeAudioWorkletProcessor,
      registerProcessor: (name: string, constructor: typeof Processor) => {
        registeredName = name
        Processor = constructor
      },
      Float32Array,
      Error,
      String,
      Math,
    })).not.toThrow()
    expect(registeredName).toBe(PITCH_WORKLET_PROCESSOR_NAME)
    expect(Processor).not.toBeNull()

    const processor = new (Processor!)({ processorOptions: { frameSize: 4096, hopSize: 2048 } })
    expect(messages[0]).toMatchObject({ type: 'ready', processorName: PITCH_WORKLET_PROCESSOR_NAME })
    for (let block = 0; block < 32; block += 1) {
      expect(processor.process([[new Float32Array(128)]])).toBe(true)
    }
    expect(messages.at(-1)).toMatchObject({ type: 'frame', frameNumber: 1, quantumSize: 128 })
  })
})

describe('inspeção HTTP do AudioWorklet', () => {
  it('aceita HTTP 200 com JavaScript e preserva os metadados', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('registerProcessor("x", class {})', {
      status: 200,
      headers: { 'content-type': 'text/javascript; charset=utf-8' },
    })))
    const result = await inspectWorkletModule('https://example.test/worklet.js')
    expect(result).toMatchObject({ httpStatus: 200, ok: true, looksLikeHtml: false })
    expect(result.contentType).toContain('text/javascript')
  })

  it('rejeita fallback HTML mesmo quando o servidor responde 200', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!doctype html><title>App</title>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    })))
    await expect(inspectWorkletModule('https://example.test/worklet.js')).rejects.toMatchObject({
      name: 'WorkletStartupError',
      stage: 'http-preflight',
      inspection: { httpStatus: 200, contentType: 'text/html', looksLikeHtml: true },
    })
  })

  it('registra URL, HTTP, MIME, mensagem, stack e estado do contexto em falhas', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new WorkletStartupError('add-module', 'falha de avaliação', {
      requestedUrl: 'https://example.test/worklet.js',
      finalUrl: 'https://example.test/assets/worklet-abc.js',
      httpStatus: 200,
      ok: true,
      contentType: 'text/javascript',
      contentLength: 100,
      looksLikeHtml: false,
    })
    const diagnostic = reportWorkletFailure(
      error,
      'add-module',
      'https://example.test/worklet.js',
      { state: 'running' } as AudioContext,
      null,
    )
    expect(diagnostic).toMatchObject({
      requestedUrl: 'https://example.test/worklet.js',
      finalUrl: 'https://example.test/assets/worklet-abc.js',
      httpStatus: 200,
      contentType: 'text/javascript',
      message: 'falha de avaliação',
      audioContextState: 'running',
      processorName: PITCH_WORKLET_PROCESSOR_NAME,
    })
    expect(diagnostic.stack).toContain('WorkletStartupError')
    expect(consoleError).toHaveBeenCalledWith('[AudioWorklet] Falha na inicialização', diagnostic)
  })
})
