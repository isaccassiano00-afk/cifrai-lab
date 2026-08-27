import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { HarmonicGroundTruth } from '../../types/harmonicAnalysis'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { evaluateHarmonicGolden } from './goldenMetrics'

interface PrivateFixture extends HarmonicGroundTruth { audioFile: string; minimumRootAccuracy?: number }

function decodePcm16Wav(path: string): { samples: Float32Array; sampleRate: number } {
  const bytes = readFileSync(path)
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`WAV inválido: ${path}`)
  let offset = 12, format = 0, channels = 0, sampleRate = 0, bits = 0, dataOffset = 0, dataLength = 0
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString('ascii', offset, offset + 4), size = bytes.readUInt32LE(offset + 4), body = offset + 8
    if (id === 'fmt ') { format = bytes.readUInt16LE(body); channels = bytes.readUInt16LE(body + 2); sampleRate = bytes.readUInt32LE(body + 4); bits = bytes.readUInt16LE(body + 14) }
    if (id === 'data') { dataOffset = body; dataLength = size; break }
    offset = body + size + (size % 2)
  }
  if (format !== 1 || bits !== 16 || !channels || !dataOffset) throw new Error('O runner privado aceita WAV PCM 16-bit mono/stereo.')
  const frameCount = dataLength / (channels * 2), samples = new Float32Array(frameCount)
  for (let frame = 0; frame < frameCount; frame += 1) for (let channel = 0; channel < channels; channel += 1) samples[frame] = (samples[frame] ?? 0) + bytes.readInt16LE(dataOffset + (frame * channels + channel) * 2) / 32768 / channels
  return { samples, sampleRate }
}

const enabled = process.env.PRIVATE_AUDIO_GOLDEN === '1'
describe.skipIf(!enabled)('goldens privados de áudio real/licenciado', () => {
  const directory = resolve(process.cwd(), 'test-audio-private')
  it('mede todos os fixtures sem versionar áudio', async () => {
    expect(existsSync(directory), 'Crie test-audio-private/ conforme docs/harmonic-testing.md').toBe(true)
    const fixtures = readdirSync(directory).filter((name) => name.endsWith('.golden.json'))
    expect(fixtures.length, 'Nenhum *.golden.json privado encontrado').toBeGreaterThan(0)
    for (const name of fixtures) {
      const fixture = JSON.parse(readFileSync(resolve(directory, name), 'utf8')) as PrivateFixture
      const audio = decodePcm16Wav(resolve(directory, fixture.audioFile))
      const result = await new DeterministicChordRecognitionEngine().analyze(audio.samples, audio.sampleRate, fixture.audioFile)
      const metrics = evaluateHarmonicGolden(result, fixture)
      console.info('[HarmonicGolden]', { fixture: name, ...metrics, events: result.chordEvents.map((event) => `${(event.startMs / 1000).toFixed(2)}:${event.chord}`), performance: result.metrics })
      expect(metrics.rootAccuracy).toBeGreaterThanOrEqual(fixture.minimumRootAccuracy ?? .35)
    }
  }, 120_000)
})
