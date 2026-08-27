import { describe, expect, it } from 'vitest'
import { rankChordCandidates } from './chordVocabulary'
import { DeterministicChordRecognitionEngine } from './deterministicChordEngine'
import { evaluateHarmonicGolden } from './goldenMetrics'
import { createSyntheticChordProgression } from './testSignal'

describe('motor harmônico polifônico', () => {
  it('ranqueia tríades sem depender do YIN', () => {
    const chroma = Array<number>(12).fill(0)
    chroma[0] = 1; chroma[4] = 0.9; chroma[7] = 0.8
    const bass = Array<number>(12).fill(0); bass[0] = 1
    const candidates = rankChordCandidates(chroma, bass)
    expect(candidates[0]?.chord).toBe('C')
    expect(candidates[0]?.quality).toBe('major')
  })

  it('produz eventos consolidados e métricas comparáveis', async () => {
    const progression = [
      { chord: 'C', durationSeconds: 1.2 }, { chord: 'F', durationSeconds: 1.2 },
      { chord: 'G', durationSeconds: 1.2 }, { chord: 'C', durationSeconds: 1.2 },
    ]
    const sampleRate = 22_050
    const result = await new DeterministicChordRecognitionEngine(4096, 2048).analyze(createSyntheticChordProgression(progression, sampleRate), sampleRate, 'golden-synthetic')
    const metrics = evaluateHarmonicGolden(result, {
      key: 'C', mode: 'major', chords: progression.map((item, index) => ({ start: index * 1200, end: (index + 1) * 1200, chord: item.chord })),
    })
    expect(result.chordEvents.length).toBeGreaterThanOrEqual(3)
    expect(result.metrics.realTimeFactor).toBeLessThan(1)
    expect(metrics.rootAccuracy).toBeGreaterThan(0.55)
    expect(metrics.falseChangesPerMinute).toBeLessThan(40)
  })
})
