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
  if (template.intervals.length === 4) {
    // A fixed complexity penalty prevented even a fully present seventh from
    // beating its triad. Energy alone also promotes guitar overtones to false
    // sevenths: require a distinct peak and a complete underlying triad, then
    // limit the bonus so an extension cannot rescue a poorly supported root.
    const triad = TEMPLATES[template.quality === 'm7' ? 1 : 0]!
    const triadMean = triad.intervals.reduce((sum, interval) => sum + (chroma[(root + interval) % 12] ?? 0), 0) / 3
    const seventhClass = (root + template.intervals[3]!) % 12
    const seventh = chroma[seventhClass] ?? 0
    const extensionEvidence = seventh / Math.max(1e-9, triadMean)
    const neighbors = ((chroma[(seventhClass + 11) % 12] ?? 0) + (chroma[(seventhClass + 1) % 12] ?? 0)) / 2
    const seventhProminence = seventh / Math.max(1e-9, neighbors)
    const triadEnergies = triad.intervals.map((interval) => chroma[(root + interval) % 12] ?? 0)
    const completeTriad = Math.min(...triadEnergies) / Math.max(1e-9, Math.max(...triadEnergies))
    const clearExtension = seventhProminence >= 1.6 && completeTriad >= .5
    return templateScore(chroma, root, triad) + (clearExtension ? clamp((extensionEvidence - .9) * .32, -.14, .035) : -.14)
  }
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
  const thirdEnergy = chroma[(root + template.intervals[1]!) % 12] ?? 0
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
  const quality = TEMPLATES.find((template) => template.suffix === suffix)!.quality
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
  keyMode: 'major' | 'minor' = 'major',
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
        const scale = keyMode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
        const diatonic = new Set(scale.map((interval) => (keyPitchClass + interval) % 12))
        // A diatonic root does not imply a diatonic quality (e.g. Fm in A minor).
        // Soft context may break ties; it must not replace spectral evidence.
        if (template.intervals.every((interval) => diatonic.has((root + interval) % 12))) score += 0.025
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
