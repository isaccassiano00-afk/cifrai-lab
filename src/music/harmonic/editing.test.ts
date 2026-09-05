import { describe, expect, it } from 'vitest'
import type { ChordEvent, PolyphonicKeyEstimate } from '../../types/harmonicAnalysis'
import { correctHarmonicKey, deleteChord, mergeChordWithNext, reconcileSections, renameSection, replaceChord, retainChordSelection, splitChord, transposeEvents, transposeHarmonicKey } from './editing'
import { detectHarmonicSections } from './structureDetector'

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

  it('mantém nomes, limites, índices e seleção após dividir, excluir e transpor', () => {
    const original = Array.from({ length: 8 }, (_, index) => event(String(index), ['C', 'F', 'Am', 'G'][index % 4]!, index * 1000, (index + 1) * 1000))
    let sections = renameSection(detectHarmonicSections(original), 'section-0', 'Minha intro')
    const divided = splitChord(original, '1')
    sections = reconcileSections(sections, divided)
    expect(sections.map((section) => [section.name, section.startEventIndex, section.endEventIndex])).toEqual([['Minha intro', 0, 4], ['Seção A', 5, 8]])
    expect(retainChordSelection(original[1]!, divided)?.id).toBe('1-a')
    expect(divided.reduce((sum, item) => sum + item.frameCount, 0)).toBe(original.reduce((sum, item) => sum + item.frameCount, 0))
    const deleted = deleteChord(divided, '1-a')
    expect(retainChordSelection(divided[1]!, deleted)?.id).toBe('1-b')
    const transposed = transposeEvents(deleted, 2)
    sections = reconcileSections(sections, transposed)
    expect(sections[0]).toMatchObject({ name: 'Minha intro', startEventIndex: 0, endEventIndex: 3, startMs: 0, endMs: 4000, signature: ['D', 'G', 'Bm', 'A'] })
    expect(sections[1]).toMatchObject({ startEventIndex: 4, endEventIndex: 7, startMs: 4000, endMs: 8000 })
    expect(retainChordSelection(deleted[1]!, transposed)?.chord).toBe('G')
  })

  it('mantém cada evento em uma seção ao unir através de fronteira e remover uma seção vazia', () => {
    const original = [event('a', 'C', 0, 1000), event('b', 'F', 1000, 2000), event('c', 'G', 2000, 3000)]
    const sections = detectHarmonicSections(original, 1)
    const merged = mergeChordWithNext(original, 'a')
    const reconciled = reconcileSections(sections, merged)
    expect(reconciled).toHaveLength(2)
    expect(reconciled.flatMap((section) => merged.slice(section.startEventIndex, section.endEventIndex + 1).map((item) => item.id))).toEqual(['a', 'c'])
    expect(reconciled[0]?.endMs).toBe(2000)
    expect(reconcileSections(reconciled, [])).toEqual([])
    expect(retainChordSelection(original[0]!, [])).toBeNull()
  })

  it('transpõe tonalidade ambígua e slash chords juntos preservando a confiança', () => {
    const key: PolyphonicKeyEstimate = { status: 'ambiguous', primary: { tonic: 'C', tonicPitchClass: 0, mode: 'major', label: 'C maior', score: .8, confidence: .55 }, alternatives: [{ tonic: 'A', tonicPitchClass: 9, mode: 'minor', label: 'A menor', score: .78, confidence: .5 }], ambiguityLabel: 'C maior / A menor' }
    const nextKey = transposeHarmonicKey(key, -2)
    expect(nextKey.ambiguityLabel).toBe('Bb maior / G menor')
    expect(nextKey.primary?.confidence).toBe(.55)
    const nextEvents = transposeEvents([event('a', 'C/E', 0, 1000)], -2, nextKey.primary!.tonic)
    expect(nextEvents[0]).toMatchObject({ chord: 'Bb/D', rootPitchClass: 10, bassPitchClass: 2 })
    expect(correctHarmonicKey(key, 'F#', 'minor').primary?.label).toBe('F# menor')
    expect(key.primary?.label).toBe('C maior')
  })

  it('pondera confiança pela duração e não perde indicação de revisão ao unir', () => {
    const first = { ...event('a', 'C', 0, 3000), confidence: .9 }
    const last = { ...event('b', 'C', 3000, 4000), confidence: .5, needsReview: true }
    expect(mergeChordWithNext([first, last], 'a')[0]).toMatchObject({ confidence: .8, frameCount: 8, needsReview: true, durationMs: 4000 })
  })
})
