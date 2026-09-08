import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const [beforePath, afterPath] = process.argv.slice(2)
if (!beforePath || !afterPath) throw new Error('Usage: node scripts/compare-harmonic-reports.mjs before/summary.json after/summary.json')
const before = JSON.parse(readFileSync(beforePath, 'utf8'))
const after = JSON.parse(readFileSync(afterPath, 'utf8'))
if (before.metricProtocol !== after.metricProtocol) throw new Error('Different metric protocols; re-score both versions before comparing.')
const percent = (value) => value === null || value === undefined ? 'n/a' : `${(value * 100).toFixed(2)}%`
const number = (value) => value === null || value === undefined ? 'n/a' : value.toFixed(2)
console.info(`Protocol: ${before.metricProtocol}; values are BEFORE → AFTER. A passing runner is not musical acceptance.`)
console.info('| Fixture | WCSR | Root | Quality | Key | False changes/min | Missed boundaries |')
console.info('| --- | --- | --- | --- | --- | --- | --- |')
for (const current of after.fixtures) {
  const previous = before.fixtures.find((item) => item.fixture === current.fixture)
  if (!previous || !previous.metrics || !current.metrics) { console.info(`| ${current.fixture} | unavailable/error | | | | | |`); continue }
  const previousArtifact = JSON.parse(readFileSync(resolve(dirname(beforePath), `${previous.fixture}.report.json`), 'utf8'))
  const currentArtifact = JSON.parse(readFileSync(resolve(dirname(afterPath), `${current.fixture}.report.json`), 'utf8'))
  if (previousArtifact.audioSha256 !== currentArtifact.audioSha256 || previousArtifact.referenceSha256 !== currentArtifact.referenceSha256) throw new Error(`Input/reference changed for ${current.fixture}; re-score both versions on the same fixture.`)
  const left = previous.metrics, right = current.metrics
  console.info(`| ${current.fixture} | ${percent(left.weightedChordSymbolRecall)} → ${percent(right.weightedChordSymbolRecall)} | ${percent(left.rootAccuracy)} → ${percent(right.rootAccuracy)} | ${percent(left.qualityAccuracy)} → ${percent(right.qualityAccuracy)} | ${left.keyAccuracy} → ${right.keyAccuracy} | ${number(left.falseChangesPerMinute)} → ${number(right.falseChangesPerMinute)} | ${left.missedBoundaryCount} → ${right.missedBoundaryCount} |`)
}
if (before.fixtures.some((item) => !after.fixtures.some((candidate) => candidate.fixture === item.fixture))) console.warn('WARNING: candidate omitted baseline fixtures. No aggregate acceptance can be inferred.')
