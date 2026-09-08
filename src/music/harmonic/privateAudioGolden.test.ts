import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { evaluateHarmonicGolden, normalizeGroundTruth } from './goldenMetrics'
import { loadPrivateFixture, regressionFailures } from './privateGoldenFixtures'

const enabled = process.env.PRIVATE_AUDIO_GOLDEN === '1'
describe.skipIf(!enabled)('goldens privados de áudio real/licenciado', () => {
  const directory = resolve(process.cwd(), 'test-audio-private')
  it('mede todos os fixtures sem versionar áudio', async () => {
    expect(existsSync(directory), 'Crie test-audio-private/ conforme docs/harmonic-testing.md').toBe(true)
    const fixtures = readdirSync(directory).filter((name) => name.endsWith('.golden.json')).sort()
    expect(fixtures.length, 'Nenhum *.golden.json privado encontrado').toBeGreaterThan(0)
    const reportsDirectory = resolve(directory, 'reports')
    mkdirSync(reportsDirectory, { recursive: true })
    const runDirectory = mkdtempSync(resolve(reportsDirectory, `${new Date().toISOString().replaceAll(':', '-')}-`))
    const engineFiles = ['deterministicChordEngine', 'harmonicSampleRate', 'fft', 'chromaExtractor', 'chordVocabulary', 'polyphonicKeyDetector', 'beatTracker', 'temporalSmoothing', 'chordEventConsolidator', 'structureDetector']
    const sourceHash = createHash('sha256')
    for (const filename of engineFiles) sourceHash.update(filename).update(readFileSync(new URL(`./${filename}.ts`, import.meta.url)))
    const engineSourceSha256 = sourceHash.digest('hex')
    const summaries: unknown[] = []
    const failures: string[] = []
    for (const name of fixtures) {
      try {
        const { fixture, audio, audioSha256, referenceSha256 } = loadPrivateFixture(directory, name)
        const result = await new DeterministicChordRecognitionEngine().analyze(audio.samples, audio.sampleRate, fixture.audioFile)
        const metrics = evaluateHarmonicGolden(result, fixture)
        const gates = regressionFailures(fixture, metrics)
        const warnings = [
          ...(!fixture.timeUnit ? ['Unidade legada: milissegundos. Declare timeUnit nos próximos fixtures.'] : []),
          ...(!fixture.provenance ? ['Origem não documentada: não contar como evidência de gravação real autorizada.'] : []),
          ...(!fixture.minimumMetrics && fixture.minimumRootAccuracy === undefined ? ['Somente medição: nenhum critério de aceitação musical definido.'] : []),
          ...(fixture.minimumRootAccuracy !== undefined ? ['minimumRootAccuracy legado: um limite baixo não comprova qualidade do produto.'] : []),
        ]
        const report = {
          schemaVersion: 2, metricProtocol: 'exact-annotated-duration-v2', fixture: name, engine: result.engine,
          engineSourceSha256, runLabel: process.env.HARMONIC_GOLDEN_LABEL ?? null,
          audioSha256, referenceSha256, timeUnit: 'milliseconds', provenance: fixture.provenance ?? null,
          warnings, regressionFailures: gates, acceptance: fixture.minimumMetrics || fixture.minimumRootAccuracy !== undefined ? gates.length ? 'failed' : 'regression-gates-passed' : 'measurement-only',
          metrics, performance: result.metrics, reference: normalizeGroundTruth(fixture),
          key: result.key, beat: result.beat, events: result.chordEvents,
          limitations: result.limitations,
        }
        writeFileSync(resolve(runDirectory, `${name}.report.json`), `${JSON.stringify(report, null, 2)}\n`)
        summaries.push({ fixture: name, audioSha256, referenceSha256, metrics, acceptance: report.acceptance, warnings })
        failures.push(...gates.map((failure) => `${name}: ${failure}`))
        console.info('[HarmonicGolden]', { fixture: name, ...metrics, acceptance: report.acceptance, warnings, performance: result.metrics })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failures.push(`${name}: ${message}`)
        summaries.push({ fixture: name, error: message })
      }
    }
    writeFileSync(resolve(runDirectory, 'summary.json'), `${JSON.stringify({ metricProtocol: 'exact-annotated-duration-v2', engineSourceSha256, runLabel: process.env.HARMONIC_GOLDEN_LABEL ?? null, generatedAt: new Date().toISOString(), fixtures: summaries, failures }, null, 2)}\n`)
    console.info('[HarmonicGolden] Relatório privado:', runDirectory)
    expect(failures, `Relatórios preservados em ${runDirectory}`).toEqual([])
  }, 120_000)
})
