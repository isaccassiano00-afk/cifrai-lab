import { createHash } from 'node:crypto'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { HarmonicGoldenMetrics, HarmonicGroundTruth } from '../../types/harmonicAnalysis'
import { normalizeGroundTruth } from './goldenMetrics'

type AccuracyMetric = 'keyAccuracy' | 'chordAccuracy' | 'rootAccuracy' | 'qualityAccuracy' | 'weightedChordSymbolRecall'
export interface PrivateFixture extends HarmonicGroundTruth {
  audioFile: string
  minimumRootAccuracy?: number
  minimumMetrics?: Partial<Record<AccuracyMetric, number>>
  provenance?: { kind: 'performed-recording' | 'sample-render' | 'user-recording'; sourceUrl: string; license: string; attribution: string; annotationSource: string; notes?: string }
}

/** Restrict reads to regular files inside the ignored fixture directory, including symlinks. */
export function resolvePrivateFile(directory: string, name: string): string {
  if (typeof name !== 'string' || !name || isAbsolute(name) || name.includes('\\') || name.split('/').includes('..')) throw new Error('O arquivo deve ter caminho relativo dentro de test-audio-private/.')
  const root = realpathSync(directory)
  const path = realpathSync(resolve(root, name))
  const child = relative(root, path)
  if (!child || child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child) || !statSync(path).isFile()) throw new Error('Arquivo fora de test-audio-private/ ou não regular.')
  return path
}

export function validatePrivateFixture(value: unknown): PrivateFixture {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Fixture precisa ser um objeto JSON.')
  const fixture = value as PrivateFixture
  normalizeGroundTruth(fixture)
  if (typeof fixture.audioFile !== 'string' || !/\.wav$/i.test(fixture.audioFile)) throw new Error('audioFile deve apontar para um WAV PCM 16-bit local.')
  const thresholds = { ...fixture.minimumMetrics, ...(fixture.minimumRootAccuracy === undefined ? {} : { rootAccuracy: fixture.minimumRootAccuracy }) }
  for (const [name, threshold] of Object.entries(thresholds)) {
    if (!['keyAccuracy', 'chordAccuracy', 'rootAccuracy', 'qualityAccuracy', 'weightedChordSymbolRecall'].includes(name) || typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('Limite de regressão inválido.')
  }
  if (fixture.provenance) {
    if (!['performed-recording', 'sample-render', 'user-recording'].includes(fixture.provenance.kind)) throw new Error('Tipo de origem inválido.')
    for (const field of ['sourceUrl', 'license', 'attribution', 'annotationSource'] as const) if (typeof fixture.provenance[field] !== 'string' || !fixture.provenance[field].trim()) throw new Error(`Origem incompleta: ${field}.`)
  }
  return fixture
}

export function decodePcm16Wav(bytes: Buffer): { samples: Float32Array; sampleRate: number } {
  if (bytes.length < 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('WAV inválido: cabeçalho RIFF/WAVE ausente.')
  const riffEnd = bytes.readUInt32LE(4) + 8
  if (riffEnd > bytes.length || riffEnd < 12) throw new Error('WAV truncado ou comprimento RIFF inválido.')
  let offset = 12, format = 0, channels = 0, sampleRate = 0, bits = 0, blockAlign = 0, dataOffset = 0, dataLength = 0
  while (offset + 8 <= riffEnd) {
    const id = bytes.toString('ascii', offset, offset + 4), size = bytes.readUInt32LE(offset + 4), body = offset + 8
    if (body + size > riffEnd) throw new Error('WAV truncado: chunk excede RIFF.')
    if (id === 'fmt ') {
      if (size < 16) throw new Error('WAV: chunk fmt curto.')
      format = bytes.readUInt16LE(body); channels = bytes.readUInt16LE(body + 2); sampleRate = bytes.readUInt32LE(body + 4)
      blockAlign = bytes.readUInt16LE(body + 12); bits = bytes.readUInt16LE(body + 14)
    }
    if (id === 'data') { if (dataOffset) throw new Error('WAV com múltiplos chunks data não suportado.'); dataOffset = body; dataLength = size }
    offset = body + size + (size % 2)
  }
  if (format !== 1 || bits !== 16 || ![1, 2].includes(channels) || sampleRate < 8000 || sampleRate > 192000 || blockAlign !== channels * 2 || !dataOffset || !dataLength || dataLength % blockAlign) throw new Error('O runner privado aceita WAV PCM 16-bit mono/stereo válido (8–192 kHz).')
  const frameCount = dataLength / blockAlign, samples = new Float32Array(frameCount)
  for (let frame = 0; frame < frameCount; frame += 1) for (let channel = 0; channel < channels; channel += 1) samples[frame] = (samples[frame] ?? 0) + bytes.readInt16LE(dataOffset + (frame * channels + channel) * 2) / 32768 / channels
  return { samples, sampleRate }
}

export function loadPrivateFixture(directory: string, name: string) {
  const jsonBytes = readFileSync(resolvePrivateFile(directory, name))
  const fixture = validatePrivateFixture(JSON.parse(jsonBytes.toString('utf8')))
  const audioPath = resolvePrivateFile(directory, fixture.audioFile)
  if (statSync(audioPath).size > 512 * 1024 * 1024) throw new Error('Fixture excede o limite local de 512 MiB.')
  const audioBytes = readFileSync(audioPath)
  const audio = decodePcm16Wav(audioBytes)
  const reference = normalizeGroundTruth(fixture)
  if (reference.at(-1)!.end > audio.samples.length / audio.sampleRate * 1000 + 1) throw new Error('A referência excede a duração do WAV. Confira timeUnit e alinhamento.')
  return { fixture, audio, audioSha256: createHash('sha256').update(audioBytes).digest('hex'), referenceSha256: createHash('sha256').update(jsonBytes).digest('hex') }
}

export function regressionFailures(fixture: PrivateFixture, metrics: HarmonicGoldenMetrics): string[] {
  const thresholds = { ...fixture.minimumMetrics, ...(fixture.minimumRootAccuracy === undefined ? {} : { rootAccuracy: fixture.minimumRootAccuracy }) }
  return Object.entries(thresholds).flatMap(([name, minimum]) => {
    const actual = metrics[name as AccuracyMetric]
    return actual === null || actual < minimum ? [`${name}: ${actual ?? 'não avaliável'} < ${minimum}`] : []
  })
}
