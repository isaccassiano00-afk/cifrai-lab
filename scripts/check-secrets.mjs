import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
const trackedFiles = tracked.length > 0
  ? tracked
  : execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)

const forbiddenNames = [
  /(^|\/)\.env(?:\.|$)/,
  /\.(?:pem|key|p12|pfx)$/i,
  /(^|\/)secrets?(?:\/|$)/i,
]

const signatures = [
  ['private key', new RegExp(['-----BEGIN ', '(?:RSA |EC |OPENSSH )?', 'PRIVATE KEY-----'].join(''))],
  ['GitHub token', new RegExp(['gh', '[ps]_', '[A-Za-z0-9_]{20,}'].join(''))],
  ['GitHub fine-grained token', new RegExp(['github', '_pat_', '[A-Za-z0-9_]{20,}'].join(''))],
  ['AWS access key', new RegExp(['AK', 'IA', '[0-9A-Z]{16}'].join(''))],
]

const findings = []
for (const file of trackedFiles) {
  if (forbiddenNames.some((pattern) => pattern.test(file)) && file !== '.env.example') {
    findings.push(`${file}: nome de arquivo reservado para segredo`)
    continue
  }

  let content
  try {
    content = readFileSync(file, 'utf8')
  } catch {
    continue
  }

  if (content.includes('\0')) continue
  for (const [label, pattern] of signatures) {
    if (pattern.test(content)) findings.push(`${file}: assinatura de ${label}`)
  }
}

if (findings.length > 0) {
  console.error('Arquivos rastreados com possiveis segredos:')
  for (const finding of findings) console.error(`- ${finding}`)
  process.exit(1)
}

console.log(`Nenhum segredo conhecido encontrado em ${trackedFiles.length} arquivos rastreados.`)
