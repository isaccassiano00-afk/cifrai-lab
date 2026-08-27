export interface DecodedAudioFile {
  samples: Float32Array
  sampleRate: number
  durationMs: number
}

export async function decodeAudioFile(file: File): Promise<DecodedAudioFile> {
  const context = new AudioContext()
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    const samples = new Float32Array(buffer.length)
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) samples[index] = (samples[index] ?? 0) + (data[index] ?? 0) / buffer.numberOfChannels
    }
    return { samples, sampleRate: buffer.sampleRate, durationMs: buffer.duration * 1000 }
  } catch (error) {
    throw new Error(`O navegador não conseguiu decodificar “${file.name}”. O suporte a WAV, MP3, M4A e AAC varia por dispositivo. ${error instanceof Error ? error.message : ''}`.trim(), { cause: error })
  } finally {
    await context.close()
  }
}
