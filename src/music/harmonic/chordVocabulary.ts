import { parseChord, pitchClassName } from '../harmony/chordParser'
import type { ChordCandidate, ChordQuality } from '../../types/harmonicAnalysis'

interface ChordTemplate {
  quality: Exclude<ChordQuality, 'none'>
  suffix: string
  intervals: number[]
  weights: number[]
  complexity: number
}

const TEMPLATES: ChordTemplate[] = [
  { quality: 'major', suffix: '', intervals: [0, 4, 7], weights: [1.1, 1, 0.82], complexity: 0 },
  { quality: 'minor', suffix: 'm', intervals: [0, 3, 7], weights: [1.1, 1, 0.82], complexity: 0 },
  { quality: 'diminished', suffix: 'dim', intervals: [0, 3, 6], weights: [1.08, 1, 0.9], complexity: 0.08 },
  { quality: 'augmented', suffix: 'aug', intervals: [0, 4, 8], weights: [1.08, 1, 0.9], complexity: 0.1 },
  { quality: 'sus2', suffix: 'sus2', intervals: [0, 2, 7], weights: [1.08, 0.92, 0.85], complexity: 0.08 },
  { quality: 'sus4', suffix: 'sus4', intervals: [0, 5, 7], weights: [1.08, 0.92, 0.85], complexity: 0.08 },
  { quality: '7', suffix: '7', intervals: [0, 4, 7, 10], weights: [1.1, 1, 0.78, 0.72], complexity: 0.14 },
  { quality: 'maj7', suffix: 'maj7', intervals: [0, 4, 7, 11], weights: [1.1, 1, 0.78, 0.72], complexity: 0.16 },
  { quality: 'm7', suffix: 'm7', intervals: [0, 3, 7, 10], weights: [1.1, 1, 0.78, 0.72], complexity: 0.14 },
]

export const SUPPORTED_CHORD_QUALITIES = TEMPLATES.map((template) => template.quality)

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function templateScore(chroma: number[], root: number, template: ChordTemplate): number {
  const chordTones = new Set(template.intervals.map((interval) => (root + interval) % 12))
  let present = 0
  let expectedWeight = 0
  template.intervals.forEach((interval, index) => {
    const weight = template.weights[index] ?? 1
    present += (chroma[(root + interval) % 12] ?? 0) * weight
    expectedWeight += weight
  })
  const outside = chroma.reduce((sum, value, pitchClass) => sum + (chordTones.has(pitchClass) ? 0 : value), 0)
  const rootEnergy = chroma[root] ?? 0
  const thirdEnergy = chroma[(root + (template.quality === 'minor' || template.quality === 'm7' || template.quality === 'diminished' ? 3 : 4)) % 12] ?? 0
  const completeness = Math.min(1, (rootEnergy + thirdEnergy) * 1.45)
  return present / expectedWeight * 0.72 + completeness * 0.2 - outside * 0.055 - template.complexity
}

export function parseDetectedChord(chord: string): Pick<ChordCandidate, 'root' | 'rootPitchClass' | 'bass' | 'bassPitchClass' | 'quality'> {
  if (chord === 'N') return { root: null, rootPitchClass: null, bass: null, bassPitchClass: null, quality: 'none' }
  const match = /^([A-G](?:#|b)?)(maj7|m7|dim|aug|sus2|sus4|m|7)?(?:\/([A-G](?:#|b)?))?$/.exec(chord)
  if (!match) throw new Error(`Acorde harmônico inválido: ${chord}`)
  const root = match?.[1] ?? null
  const suffix = match?.[2] ?? ''
  const bass = match?.[3] ?? null
  const quality: ChordQuality = suffix === 'm' ? 'minor' : suffix === '' ? 'major' : suffix as ChordQuality
  return {
    root,
    rootPitchClass: root ? parseChord(root).rootPitchClass : null,
    bass,
    bassPitchClass: bass ? parseChord(bass).rootPitchClass : null,
    quality,
  }
}

export function rankChordCandidates(
  chroma: number[],
  bassChroma: number[],
  keyPitchClass: number | null = null,
  preferFlats = false,
  rms = 1,
): ChordCandidate[] {
  if (rms < 0.004 || chroma.every((value) => value < 1e-6)) {
    return [{ chord: 'N', root: null, rootPitchClass: null, bass: null, bassPitchClass: null, quality: 'none', score: 1, confidence: 1 }]
  }
  const candidates: ChordCandidate[] = []
  const strongestBass = bassChroma.reduce((best, value, index) => value > (bassChroma[best] ?? 0) ? index : best, 0)
  const bassStrength = bassChroma[strongestBass] ?? 0
  for (let root = 0; root < 12; root += 1) {
    for (const template of TEMPLATES) {
      let score = templateScore(chroma, root, template)
      score += (bassChroma[root] ?? 0) * 0.11
      if (keyPitchClass !== null) {
        const diatonic = new Set([0, 2, 4, 5, 7, 9, 11].map((interval) => (keyPitchClass + interval) % 12))
        if (diatonic.has(root)) score += 0.025
      }
      const rootName = pitchClassName(root, preferFlats)
      const chordTones = template.intervals.map((interval) => (root + interval) % 12)
      const slashEvidence = strongestBass !== root && chordTones.includes(strongestBass) && bassStrength >= 0.48
      const bass = slashEvidence ? pitchClassName(strongestBass, preferFlats) : null
      candidates.push({
        chord: `${rootName}${template.suffix}${bass ? `/${bass}` : ''}`,
        root: rootName,
        rootPitchClass: root,
        bass,
        bassPitchClass: bass ? strongestBass : null,
        quality: template.quality,
        score,
        confidence: 0,
      })
    }
  }
  candidates.sort((left, right) => right.score - left.score)
  const best = candidates[0]?.score ?? 0
  const second = candidates[1]?.score ?? 0
  const margin = Math.max(0, best - second)
  return candidates.slice(0, 8).map((candidate, index) => ({
    ...candidate,
    confidence: clamp(0.42 + (candidate.score - (candidates[8]?.score ?? 0)) * 0.85 + (index === 0 ? margin * 1.8 : 0)),
  }))
}
