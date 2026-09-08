import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeAudioFile } from './audioFileDecoder'

const channels = [new Float32Array([.5, -.5, 1, -1]), new Float32Array([-.5, .5, .5, -.5])]
const decodedBuffer = { sampleRate: 44100, duration: 4 / 44100, length: 4, numberOfChannels: 2, getChannelData: (channel: number) => channels[channel]! }
const decode = vi.fn(async () => decodedBuffer)
const close = vi.fn(async () => undefined)
const playback = vi.fn(function () { return { decodeAudioData: decode, close } })
const offline = vi.fn(function () { return { decodeAudioData: decode } })
const input = { name: 'recording.wav', size: 100, arrayBuffer: vi.fn(async () => new ArrayBuffer(100)) } as unknown as File

beforeEach(() => {
  vi.clearAllMocks()
  decode.mockResolvedValue(decodedBuffer)
  vi.stubGlobal('AudioContext', playback)
  vi.stubGlobal('OfflineAudioContext', offline)
})
afterEach(() => vi.unstubAllGlobals())

describe('decodificação de arquivo com taxa explícita somente para harmonia', () => {
  it('usa OfflineAudioContext na taxa solicitada e faz downmix real de todos os canais', async () => {
    const result = await decodeAudioFile(input, { sampleRate: 44100 })
    expect(offline).toHaveBeenCalledExactlyOnceWith(1, 1, 44100)
    expect(playback).not.toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
    expect(result).toEqual({ samples: new Float32Array([0, 0, .75, -.75]), sampleRate: 44100, durationMs: 4 / 44100 * 1000 })
  })

  it('preserva AudioContext padrão para o fluxo vocal e fecha após decodificar', async () => {
    await decodeAudioFile(input)
    expect(playback).toHaveBeenCalledExactlyOnceWith()
    expect(offline).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })

  it('recusa taxa efetiva diferente da solicitada sem informar resultados incoerentes', async () => {
    decode.mockResolvedValue({ ...decodedBuffer, sampleRate: 48000 })
    await expect(decodeAudioFile(input, { sampleRate: 44100 })).rejects.toThrow('solicitou 44100 Hz, mas recebeu 48000 Hz')
  })

  it('preserva causa e mensagem de falha e libera contexto de reprodução', async () => {
    const cause = new DOMException('codec failed', 'EncodingError')
    decode.mockRejectedValue(cause)
    await expect(decodeAudioFile(input)).rejects.toMatchObject({ cause, message: expect.stringContaining('codec failed') })
    expect(close).toHaveBeenCalledOnce()
  })

  it('valida tamanho, duração e taxa antes de analisar', async () => {
    await expect(decodeAudioFile({ ...input, size: 0 })).rejects.toThrow('vazio')
    await expect(decodeAudioFile({ ...input, size: 50 * 1024 * 1024 + 1 })).rejects.toThrow('50 MB')
    for (const sampleRate of [0, 44100.5, NaN, 192001]) await expect(decodeAudioFile(input, { sampleRate })).rejects.toThrow('Sample rate de decodificação inválido')
    expect(decode).not.toHaveBeenCalled()
    decode.mockResolvedValue({ ...decodedBuffer, duration: 301 })
    await expect(decodeAudioFile(input, { sampleRate: 44100 })).rejects.toThrow('5 minutos')
  })
})
