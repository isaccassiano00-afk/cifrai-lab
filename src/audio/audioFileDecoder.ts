export interface DecodedAudioFile {
  samples: Float32Array
  sampleRate: number
  durationMs: number
}

export async function decodeAudioFile(file: File, options: { sampleRate?: number } = {}): Promise<DecodedAudioFile> {
  if (file.size === 0) throw new Error('O arquivo de áudio está vazio.')
  if (file.size > 50 * 1024 * 1024) throw new Error('O limite local é 50 MB. Escolha um trecho menor para preservar a memória do dispositivo.')
  if (options.sampleRate !== undefined && (!Number.isInteger(options.sampleRate) || options.sampleRate < 8000 || options.sampleRate > 192000)) throw new Error('Sample rate de decodificação inválido.')
  let playbackContext: AudioContext | null = null
  try {
    const context = options.sampleRate === undefined ? (playbackContext = new AudioContext()) : new OfflineAudioContext(1, 1, options.sampleRate)
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    if (options.sampleRate !== undefined && buffer.sampleRate !== options.sampleRate) throw new Error(`A decodificação solicitou ${options.sampleRate} Hz, mas recebeu ${buffer.sampleRate} Hz.`)
    if (buffer.duration > 300) throw new Error('O limite local é 5 minutos. Escolha um trecho menor.')
    const samples = new Float32Array(buffer.length)
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) samples[index] = (samples[index] ?? 0) + (data[index] ?? 0) / buffer.numberOfChannels
    }
    return { samples, sampleRate: buffer.sampleRate, durationMs: buffer.duration * 1000 }
  } catch (error) {
    throw new Error(`O navegador não conseguiu decodificar “${file.name}”. O suporte a WAV, MP3, M4A e AAC varia por dispositivo. ${error instanceof Error ? error.message : ''}`.trim(), { cause: error })
  } finally {
    await playbackContext?.close()
  }
}
