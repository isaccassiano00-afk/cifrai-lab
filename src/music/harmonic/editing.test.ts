import { describe, expect, it } from 'vitest'
import type { ChordEvent } from '../../types/harmonicAnalysis'
import { mergeChordWithNext, replaceChord, splitChord, transposeEvents } from './editing'

const event = (id: string, chord: string, startMs: number, endMs: number): ChordEvent => ({ id, chord, startMs, endMs, durationMs: endMs - startMs, root: 'C', rootPitchClass: 0, bass: null, bassPitchClass: null, quality: 'major', confidence: .8, frameCount: 4, needsReview: false })

describe('edição de cifra detectada', () => {
  it('corrige, divide, une e transpõe sem mutar a entrada', () => {
    const original = [event('a', 'C', 0, 1000), event('b', 'F', 1000, 2000)]
    expect(replaceChord(original, 'a', 'Am')[0]?.quality).toBe('minor')
    expect(splitChord(original, 'a')).toHaveLength(3)
    expect(mergeChordWithNext(original, 'a')[0]?.endMs).toBe(2000)
    expect(transposeEvents(original, 2).map((item) => item.chord)).toEqual(['D', 'G'])
    expect(original[0]?.chord).toBe('C')
  })

  it('rejeita símbolos fora do vocabulário inicial', () => {
    expect(() => replaceChord([event('a', 'C', 0, 1000)], 'a', 'qualquer-coisa')).toThrow('Acorde harmônico inválido')
  })
})
