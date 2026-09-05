import { describe, expect, it } from 'vitest'
import type { HarmonicFrame } from '../../types/harmonicAnalysis'
import { detectPolyphonicKey } from './polyphonicKeyDetector'

function framesForChords(chords: number[][], frameDuration = 250): HarmonicFrame[] {
  return chords.flatMap((notes, chordIndex) => Array.from({ length: 8 }, (_, index) => {
    const hpcp = Array<number>(12).fill(0)
    notes.forEach((note) => { hpcp[note] = 1 })
    return { timestampMs: (chordIndex * 8 + index) * frameDuration, durationMs: frameDuration, rms: .1, hpcp,
      chroma: hpcp, bassChroma: [], spectrum: [], spectralFlux: 0, candidates: [], selectedChord: 'N', confidence: 0 }
  }))
}

describe('incerteza da tonalidade polifônica', () => {
  it('espera evidência ativa suficiente e ignora frames inválidos', () => {
    const short = framesForChords([[0, 4, 7]]).slice(0, 3)
    expect(detectPolyphonicKey(short).status).toBe('insufficient')
    expect(detectPolyphonicKey(short.map((frame) => ({ ...frame, hpcp: Array<number>(12).fill(Number.NaN) }))).primary).toBeNull()
  })

  it('não confunde uma tríade estática ou perfil uniforme com tonalidade estabelecida', () => {
    const held = framesForChords([[0, 4, 7], [0, 4, 7], [0, 4, 7]])
    expect(detectPolyphonicKey(held).status).toBe('ambiguous')
    const uniform = held.map((frame) => ({ ...frame, hpcp: Array<number>(12).fill(1) }))
    expect(detectPolyphonicKey(uniform).status).toBe('ambiguous')
  })

  it('estima um centro maior a partir de evidência harmônica variável', () => {
    const result = detectPolyphonicKey(framesForChords([[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]]))
    expect(result.primary).toMatchObject({ tonic: 'C', mode: 'major' })
    expect(result.status).toBe('estimated')
  })

  it('permite centro menor sem converter automaticamente em maior', () => {
    const result = detectPolyphonicKey(framesForChords([[9, 0, 4], [2, 5, 9], [4, 8, 11], [9, 0, 4]]))
    expect(result.primary).toMatchObject({ tonic: 'A', mode: 'minor' })
  })
})
