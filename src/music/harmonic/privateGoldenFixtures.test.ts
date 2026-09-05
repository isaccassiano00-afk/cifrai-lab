import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodePcm16Wav, loadPrivateFixture, resolvePrivateFile, validatePrivateFixture } from './privateGoldenFixtures'

const temporaryDirectories: string[] = []
afterEach(() => { for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

function wav(): Buffer {
  const bytes = Buffer.alloc(48)
  bytes.write('RIFF'); bytes.writeUInt32LE(40, 4); bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(2, 22); bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(32000, 28)
  bytes.writeUInt16LE(4, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(4, 40)
  bytes.writeInt16LE(16384, 44); bytes.writeInt16LE(-8192, 46)
  return bytes
}

describe('fixtures privados e decodificador WAV', () => {
  it('faz downmix stereo PCM16 e rejeita RIFF/chunk truncado', () => {
    expect(decodePcm16Wav(wav()).samples[0]).toBe(.125)
    expect(() => decodePcm16Wav(wav().subarray(0, 45))).toThrow('truncado')
    const invalid = wav(); invalid.writeUInt32LE(1000, 40)
    expect(() => decodePcm16Wav(invalid)).toThrow('truncado')
  })

  it('rejeita WAV com canal, alinhamento ou formato não suportado', () => {
    const bytes = wav(); bytes.writeUInt16LE(3, 22)
    expect(() => decodePcm16Wav(bytes)).toThrow('mono/stereo')
    const float = wav(); float.writeUInt16LE(3, 20)
    expect(() => decodePcm16Wav(float)).toThrow('PCM')
  })

  it('rejeita path traversal e symlink que sai do diretório privado', () => {
    const directory = mkdtempSync(join(tmpdir(), 'cifrai-golden-test-')); temporaryDirectories.push(directory)
    const privateRoot = join(directory, 'private'); mkdirSync(privateRoot)
    writeFileSync(join(directory, 'outside.wav'), wav()); symlinkSync(join(directory, 'outside.wav'), join(privateRoot, 'link.wav'))
    expect(() => resolvePrivateFile(privateRoot, '../outside.wav')).toThrow('relativo')
    expect(() => resolvePrivateFile(privateRoot, 'link.wav')).toThrow('fora')
  })

  it('rejeita ground truth que excede a duração por unidade incorreta', () => {
    const directory = mkdtempSync(join(tmpdir(), 'cifrai-golden-test-')); temporaryDirectories.push(directory)
    writeFileSync(join(directory, 'audio.wav'), wav())
    writeFileSync(join(directory, 'test.golden.json'), JSON.stringify({ key: 'C', timeUnit: 'seconds', audioFile: 'audio.wav', chords: [{ start: 0, end: 4000, chord: 'C' }] }))
    expect(() => loadPrivateFixture(directory, 'test.golden.json')).toThrow('excede')
  })

  it('rejeita limites inválidos em vez de aceitar silenciosamente um fixture', () => {
    const fixture = { key: 'C', audioFile: 'audio.wav', chords: [{ start: 0, end: 1, chord: 'C' }] }
    expect(() => validatePrivateFixture({ ...fixture, minimumMetrics: { rootAccuracy: -1 } })).toThrow('Limite')
    expect(() => validatePrivateFixture({ ...fixture, minimumMetrics: { imaginaryMetric: .5 } })).toThrow('Limite')
    expect(validatePrivateFixture(fixture).minimumRootAccuracy).toBeUndefined()
  })
})
