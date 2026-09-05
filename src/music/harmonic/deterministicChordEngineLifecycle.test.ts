import { describe, expect, it } from 'vitest'
import type { HarmonicAnalysisUpdate } from '../../types/harmonicAnalysis'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { createSyntheticChordProgression } from './testSignal'

describe('ciclo da análise de arquivo', () => {
  it('recusa áudio vazio, sample rate inválido e PCM não finito', async () => {
    const engine = new DeterministicChordRecognitionEngine()
    await expect(engine.analyze(new Float32Array(), 22050)).rejects.toThrow()
    await expect(engine.analyze(new Float32Array(4096), 0)).rejects.toThrow()
    const invalid = new Float32Array(4096); invalid[50] = Number.NaN
    await expect(engine.analyze(invalid, 22050)).rejects.toThrow('amostras inválidas')
    invalid[50] = Number.POSITIVE_INFINITY
    await expect(engine.analyze(invalid, 22050)).rejects.toThrow('amostras inválidas')
  })

  it('cancela antes de começar e durante processamento sem publicar resultado final', async () => {
    const samples = createSyntheticChordProgression([{ chord: 'C', durationSeconds: 4 }], 22050)
    const engine = new DeterministicChordRecognitionEngine()
    const preAborted = new AbortController(); preAborted.abort()
    await expect(engine.analyze(samples, 22050, 'cancelado', undefined, preAborted.signal)).rejects.toMatchObject({ name: 'AbortError' })
    const controller = new AbortController()
    const phases: string[] = []
    await expect(engine.analyze(samples, 22050, 'cancelado durante leitura', (update) => {
      phases.push(update.phase)
      if (update.phase === 'features') controller.abort()
    }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(phases).toContain('features')
    expect(phases).not.toContain('complete')
  })

  it('publica progresso com eventos consolidados e tempo real de leitura', async () => {
    const samples = createSyntheticChordProgression([
      { chord: 'C', durationSeconds: 2 }, { chord: 'F', durationSeconds: 2 }, { chord: 'G', durationSeconds: 2 },
    ], 22050)
    const updates: HarmonicAnalysisUpdate[] = []
    const result = await new DeterministicChordRecognitionEngine().analyze(samples, 22050, 'stream de arquivo', (update) => updates.push(update))
    const partials = updates.filter((update) => update.phase === 'features')
    expect(partials.length).toBeGreaterThan(1)
    expect(partials.every((update) => update.totalMs === 6000 && update.elapsedMs! > 0 && update.elapsedMs! <= 6000)).toBe(true)
    expect(partials.some((update) => update.chordEvents!.length > 0 && update.currentChord !== null)).toBe(true)
    expect(partials.every((update, index) => !index || update.progress > partials[index - 1]!.progress)).toBe(true)
    expect(updates.at(-1)).toMatchObject({ phase: 'complete', progress: 1, elapsedMs: 6000, chordEvents: result.chordEvents })
  })
})
