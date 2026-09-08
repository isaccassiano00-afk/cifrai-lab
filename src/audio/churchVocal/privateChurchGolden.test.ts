import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodePcm16Wav, resolvePrivateFile } from '../../music/harmonic/privateGoldenFixtures'
import { importSongsFromJson } from '../../library/importers/jsonSongImporter'
import { ProgressiveSongRecognizer } from '../../music/matching/songRecognitionEngine'
import { normalizeMelodyEvents } from '../../melody/melodyRepresentation'
import { analyzeSamples } from '../offlineAnalyzer'
import { evaluateChurchVocal, validateChurchFixture, type RecognitionCheckpoint } from './goldenMetrics'

describe.skipIf(process.env.CHURCH_VOCAL_GOLDEN !== '1')('gravações vocais autorizadas — nunca fixtures sintéticas', () => {
  it('gera métricas por categoria sem inventar gravações ou aprovar categoria ausente', async () => {
    const root = resolve('test-audio-private/church-vocal')
    expect(existsSync(root), 'NÃO VALIDADO AINDA: adicione gravações autorizadas conforme docs/church-vocal-testing.md').toBe(true)
    const fixtures = readdirSync(root).filter((name) => name.endsWith('.church.json'))
    expect(fixtures.length, 'NÃO VALIDADO AINDA: nenhuma referência *.church.json encontrada').toBeGreaterThan(0)
    mkdirSync(resolve(root, 'reports'), { recursive: true })
    const output = mkdtempSync(resolve(root, 'reports', 'run-'))
    const sourceHash = createHash('sha256')
    const hashSources = (directory: string) => {
      for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const path = resolve(directory, entry.name)
        if (entry.isDirectory()) hashSources(path)
        else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) sourceHash.update(path.slice(process.cwd().length + 1)).update(readFileSync(path))
      }
    }
    for (const directory of ['src/audio', 'src/music', 'src/melody', 'src/types', 'src/library']) hashSources(resolve(directory))
    sourceHash.update(readFileSync(resolve('package-lock.json')))
    const engineSourceSha256 = sourceHash.digest('hex')
    const reports: Array<{ fixture: string; category: string; metrics: ReturnType<typeof evaluateChurchVocal> }> = []
    for (const name of fixtures) {
      const truthBytes = readFileSync(resolvePrivateFile(root, name))
      const truth = validateChurchFixture(JSON.parse(truthBytes.toString('utf8')))
      const path = resolvePrivateFile(root, truth.audioFile)
      expect(statSync(path).size).toBeLessThanOrEqual(50 * 1024 * 1024)
      const audioBytes = readFileSync(path)
      const audio = decodePcm16Wav(audioBytes)
      const durationMs = audio.samples.length / audio.sampleRate * 1000
      expect(durationMs).toBeLessThanOrEqual(300_000)
      expect(Math.max(truth.pitch.at(-1)!.endMs, truth.notes.at(-1)?.endMs ?? 0)).toBeLessThanOrEqual(durationMs + 1)
      const catalogBytes = readFileSync(resolvePrivateFile(root, truth.catalogFile))
      const songs = importSongsFromJson(catalogBytes.toString('utf8'))
      expect(songs.length, 'Use catálogo autorizado com referências/distratores, inclusive nos negativos.').toBeGreaterThan(0)
      if (truth.songId) expect(songs.some((song) => song.id === truth.songId && song.versions.some((version) => version.validated))).toBe(true)
      const recognizer = new ProgressiveSongRecognizer(); recognizer.setLibrary(songs)
      const checkpoints: RecognitionCheckpoint[] = []
      const result = await analyzeSamples(audio.samples, audio.sampleRate, (update) => {
        checkpoints.push({ timestampMs: update.progress * durationMs, recognition: recognizer.evaluate(normalizeMelodyEvents(update.notes.slice(-32))) })
      })
      checkpoints.push({ timestampMs: durationMs, recognition: recognizer.evaluate(normalizeMelodyEvents(result.notes.slice(-32))) })
      const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
      const report = { fixture: name, category: truth.category, recordingContext: truth.recordingContext, acceptance: 'measurement-only', metricProtocol: 'church-vocal-duration-v1', engineSourceSha256,
        audioSha256: hash(audioBytes), truthSha256: hash(truthBytes), catalogSha256: hash(catalogBytes),
        metrics: evaluateChurchVocal(result, truth, checkpoints), performance: result.metrics,
        limitations: ['Processamentos getUserMedia não podem ser simulados por arquivo já gravado.', 'VAD é proxy de periodicidade; não valida discriminação canto/fala/instrumentos.', 'Resultados de uma categoria não aprovam as demais.'], result, checkpoints }
      reports.push(report)
      writeFileSync(resolve(output, `${name}.report.json`), JSON.stringify(report, null, 2))
      console.info('[ChurchVocalGolden]', { fixture: name, category: truth.category, metrics: report.metrics })
    }
    const categories = Object.fromEntries('ABCDEFGHIJKLMNO'.split('').map((category) => [category, reports.some((report) => report.category === category) ? 'MEDIDO — NÃO SIGNIFICA APROVADO' : 'NÃO VALIDADO AINDA']))
    writeFileSync(resolve(output, 'summary.json'), JSON.stringify({ metricProtocol: 'church-vocal-duration-v1', engineSourceSha256, categories, reports: reports.map(({ fixture, category, metrics }) => ({ fixture, category, metrics })) }, null, 2))
    console.info('[ChurchVocalGolden] Relatórios locais:', output)
  }, 120_000)
})
