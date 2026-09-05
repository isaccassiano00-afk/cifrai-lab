import { describe, expect, it } from 'vitest'
import { pitchClassName } from '../harmony/chordParser'
import { parseDetectedChord, rankChordCandidates } from './chordVocabulary'

const normalize = (values: number[]) => {
  const norm = Math.hypot(...values)
  return values.map((value) => value / norm)
}

describe('vocabulário harmônico', () => {
  it.each([
    ['', 'major', [0, 4, 7]], ['m', 'minor', [0, 3, 7]],
    ['dim', 'diminished', [0, 3, 6]], ['aug', 'augmented', [0, 4, 8]],
    ['sus2', 'sus2', [0, 2, 7]], ['sus4', 'sus4', [0, 5, 7]],
    ['7', '7', [0, 4, 7, 10]], ['maj7', 'maj7', [0, 4, 7, 11]], ['m7', 'm7', [0, 3, 7, 10]],
  ] as const)('ranqueia %s com evidência das notas, nas doze raízes', (suffix, quality, intervals) => {
    for (let root = 0; root < 12; root += 1) {
      const chroma = Array<number>(12).fill(0)
      intervals.forEach((interval) => { chroma[(root + interval) % 12] = 1 })
      const bass = Array<number>(12).fill(0); bass[root] = 1
      const best = rankChordCandidates(normalize(chroma), bass)[0]!
      expect(best.chord).toBe(`${pitchClassName(root, false)}${suffix}`)
      expect(best.quality).toBe(quality)
      expect(parseDetectedChord(best.chord).quality).toBe(quality)
    }
  })

  it('prefere tríade quando a sétima tem apenas energia residual', () => {
    const chroma = Array<number>(12).fill(0)
    chroma[0] = 1; chroma[4] = .9; chroma[7] = .8; chroma[10] = .25; chroma[11] = .2
    const bass = Array<number>(12).fill(0); bass[0] = 1
    expect(rankChordCandidates(normalize(chroma), bass)[0]?.chord).toBe('C')
  })

  it('exige uma sétima distinta do vazamento espectral e uma tríade completa', () => {
    const smeared = Array<number>(12).fill(.1)
    smeared[0] = 1; smeared[4] = .9; smeared[7] = .8
    smeared[11] = .85; smeared[10] = .6
    const bass = Array<number>(12).fill(0); bass[0] = 1
    expect(rankChordCandidates(normalize(smeared), bass)[0]?.chord).toBe('C')
    const missingThird = Array<number>(12).fill(0)
    missingThird[0] = 1; missingThird[4] = .1; missingThird[7] = 1; missingThird[10] = 1
    expect(rankChordCandidates(normalize(missingThird), bass)[0]?.chord).not.toBe('C7')
  })

  it('preserva root, baixo, enarmonia e qualidades canônicas no parser', () => {
    expect(parseDetectedChord('Bbdim/Db')).toMatchObject({ rootPitchClass: 10, bassPitchClass: 1, quality: 'diminished' })
    expect(parseDetectedChord('Ebaug/G')).toMatchObject({ rootPitchClass: 3, bassPitchClass: 7, quality: 'augmented' })
    expect(() => parseDetectedChord('Cgarbage')).toThrow()
  })

  it('usa os graus menores do contexto tonal sem forçar um acorde ausente', () => {
    const chroma = Array<number>(12).fill(0)
    chroma[0] = 1; chroma[4] = .9; chroma[7] = .8
    const bass = Array<number>(12).fill(0); bass[0] = 1
    const noKey = rankChordCandidates(normalize(chroma), bass)[0]!
    const minor = rankChordCandidates(normalize(chroma), bass, 9, false, 1, 'minor')[0]!
    const major = rankChordCandidates(normalize(chroma), bass, 9, false, 1, 'major')[0]!
    expect(minor.chord).toBe('C')
    expect(minor.score - noKey.score).toBeCloseTo(.025)
    expect(major.score).toBeCloseTo(noKey.score)
  })

  it('não bonifica qualidade fora da escala só porque a raiz está no tom', () => {
    const chroma = Array<number>(12).fill(0)
    chroma[5] = 1; chroma[8] = .9; chroma[0] = .8
    const bass = Array<number>(12).fill(0); bass[5] = 1
    const noContext = rankChordCandidates(normalize(chroma), bass)[0]!
    const minorContext = rankChordCandidates(normalize(chroma), bass, 9, false, 1, 'minor')[0]!
    expect(minorContext.chord).toBe('Fm')
    expect(minorContext.score).toBeCloseTo(noContext.score)
  })
})
