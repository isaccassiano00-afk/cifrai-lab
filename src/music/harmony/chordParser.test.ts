import { describe, expect, it } from 'vitest'
import { parseChord, transposeChord, transposeKeyName } from './chordParser'

describe('parser e transposição de acordes', () => {
  it('preserva qualidade, extensão, alteração e slash chord', () => {
    expect(parseChord('D7(b9)/F#')).toMatchObject({ root: 'D', suffix: '7(b9)', bass: 'F#' })
    expect(transposeChord('D7(b9)/F#', 2, 'E')).toBe('E7(b9)/G#')
  })

  it('respeita enharmonia do tom alvo', () => {
    expect(transposeChord('C', 10, 'Bb')).toBe('Bb')
    expect(transposeKeyName('F', 2)).toBe('G')
  })

  it.each(['Cmaj7', 'Am7', 'Bdim', 'Caug', 'Dsus4', 'Fadd9', 'G13'])('aceita %s', (symbol) => {
    expect(parseChord(symbol).root).toMatch(/^[A-G]/)
  })
})
