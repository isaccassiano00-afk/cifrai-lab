// Downloads only pinned archive members, never the 657 MB audio ZIP.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

const root = new URL('../test-audio-private/', import.meta.url)
const dataRoot = new URL('guitarset/', root)
const source = 'https://zenodo.org/records/3371780'
const fixtures = [
  { id: '00_Rock1-130-A_comp', wav: 'deb5aa62bc4ba99e394574a44bbfb95c22c789f8a4c4b4d8d5eccc0aa5e8392d', jams: 'b33706653eca2bbcb2811ef6095cda5b7593e7af6cdf20d2e57c1d8715043e69' },
  { id: '00_SS1-68-E_comp', wav: 'f301b36c16e3a4e7646905f1f8da82f539afbacccdbf33928dc77a0a4f55b7b7', jams: 'a7246f6140ed3d83124cf01c47b1382b0bbe34bee3ef7d2634596a8b99cf0a83' },
  { id: '00_BN1-129-Eb_comp', wav: '59e1e3c9bebdabd48afe28050a2c031e6cf36e5697268301cdf2e74bc66b71f1', jams: 'cd79564c51d0dec7d04e010d31525e9f7d2b9d41cf6116118a66ac5a8c181007' },
  { id: '02_Rock3-148-C_comp', wav: '0ce12b6c42e79f6d02e82577b7128de77c2c02d79f4b6600833df2afdbdfa5ff', jams: 'd75dd5d5d0b5d569b86b8519972dc87241e22330f8692df419728cf5cd2a7d8f' },
]
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function fetchRange(url, start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end - start > 10_000_000) throw new Error('Invalid or excessive ZIP range.')
  const response = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal: AbortSignal.timeout(60_000) })
  if (response.status !== 206 || Number(response.headers.get('content-length')) !== end - start + 1) {
    await response.body?.cancel()
    throw new Error(`Server must honor bounded range requests (${response.status}).`)
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length !== end - start + 1) throw new Error('Truncated ZIP range.')
  return bytes
}

async function archiveEntries(name) {
  const url = `${source}/files/${name}?download=1`
  const header = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(30_000) })
  const size = Number(header.headers.get('content-length'))
  if (!header.ok || !Number.isInteger(size) || size < 65_536) throw new Error('Invalid archive metadata.')
  const tail = await fetchRange(url, size - 65_536, size - 1)
  const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (eocd < 0 || eocd + 22 > tail.length) throw new Error('ZIP directory not found.')
  const length = tail.readUInt32LE(eocd + 12), offset = tail.readUInt32LE(eocd + 16)
  const directory = await fetchRange(url, offset, offset + length - 1)
  const entries = []
  for (let cursor = 0; cursor + 46 <= directory.length && directory.readUInt32LE(cursor) === 0x02014b50;) {
    const nameLength = directory.readUInt16LE(cursor + 28), extraLength = directory.readUInt16LE(cursor + 30), commentLength = directory.readUInt16LE(cursor + 32)
    entries.push({ name: directory.toString('utf8', cursor + 46, cursor + 46 + nameLength), method: directory.readUInt16LE(cursor + 10), compressedSize: directory.readUInt32LE(cursor + 20), size: directory.readUInt32LE(cursor + 24), offset: directory.readUInt32LE(cursor + 42), url })
    cursor += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

async function download(entry, filename, expectedHash) {
  const target = new URL(filename, dataRoot)
  if (existsSync(target)) {
    if (sha256(readFileSync(target)) !== expectedHash) throw new Error(`Existing file differs; preserved: ${filename}`)
    return
  }
  if (!entry || entry.size > 10_000_000 || ![0, 8].includes(entry.method)) throw new Error(`Unsupported archive member: ${filename}`)
  const header = await fetchRange(entry.url, entry.offset, entry.offset + 29)
  if (header.readUInt32LE(0) !== 0x04034b50) throw new Error('Invalid local ZIP header.')
  const offset = entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28)
  const compressed = await fetchRange(entry.url, offset, offset + entry.compressedSize - 1)
  const bytes = entry.method === 8 ? inflateRawSync(compressed, { maxOutputLength: 10_000_000 }) : compressed
  if (bytes.length !== entry.size || sha256(bytes) !== expectedHash) throw new Error(`Source checksum mismatch: ${filename}`)
  writeFileSync(target, bytes, { flag: 'wx' })
  console.info(`Downloaded ${filename}: ${bytes.length} bytes, SHA-256 verified.`)
}

mkdirSync(dataRoot, { recursive: true })
const audio = fixtures.every((fixture) => existsSync(new URL(`${fixture.id}_mic.wav`, dataRoot))) ? [] : await archiveEntries('audio_mono-mic.zip')
const annotations = fixtures.every((fixture) => existsSync(new URL(`${fixture.id}.jams`, dataRoot))) ? [] : await archiveEntries('annotation.zip')
for (const fixture of fixtures) {
  const wavName = `${fixture.id}_mic.wav`, jamsName = `${fixture.id}.jams`
  await download(audio.find((entry) => entry.name === wavName), wavName, fixture.wav)
  await download(annotations.find((entry) => entry.name === jamsName || entry.name.endsWith(`/${jamsName}`)), jamsName, fixture.jams)
  const target = new URL(`guitarset-${fixture.id}.golden.json`, root)
  if (existsSync(target)) { console.info(`Preserving existing reference: ${target.pathname}`); continue }
  const jams = JSON.parse(readFileSync(new URL(jamsName, dataRoot), 'utf8'))
  const annotation = jams.annotations.find((item) => item.namespace === 'chord' && item.annotation_metadata.data_source === 'Semi-automatic chord transcription with manual verification')
  const [key, mode] = jams.annotations.find((item) => item.namespace === 'key_mode').data[0].value.split(':')
  if (!annotation?.data?.length || !key || !['major', 'minor'].includes(mode)) throw new Error('Expected official annotation missing.')
  const golden = {
    audioFile: `guitarset/${wavName}`, timeUnit: 'seconds', key, mode,
    provenance: {
      kind: 'performed-recording', sourceUrl: source, license: 'CC BY 4.0',
      attribution: 'Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye, Juan P. Bello. GuitarSet: A Dataset for Guitar Transcription, ISMIR 2018.',
      annotationSource: `GuitarSet v1.1.0 annotation.zip/${jamsName}; chord v0.9, ${annotation.annotation_metadata.data_source}; key_mode`,
      notes: 'Original microphone recording, unmodified. Harte labels preserve inversions and unsupported extensions. Official roots and segmentation derive from the score; voicings were manually verified using separate-string transcription. Timing is not an independent hand-labeled onset audit. Measurement only, no product-acceptance threshold.',
    },
    chords: annotation.data.map((item) => ({ start: item.time, end: item.time + item.duration, chord: item.value })),
  }
  writeFileSync(target, `${JSON.stringify(golden, null, 2)}\n`, { flag: 'wx' })
}
console.info('Four performed guitar references ready. The 02_Rock3 clip was held out until engine freeze on 2026-09-05. Run npm run test:harmony:private. Audio remains ignored by Git.')
