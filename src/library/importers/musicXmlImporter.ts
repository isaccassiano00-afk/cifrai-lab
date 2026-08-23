import { getPitchClass, midiToFrequency, midiToNoteParts } from '../../music/noteUtils'
import type { MusicalMode, SongMelodyEvent } from '../../types/song'

const STEP_TO_PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const FIFTHS_TO_KEY: Record<number, string> = {
  [-7]: 'Cb', [-6]: 'Gb', [-5]: 'Db', [-4]: 'Ab', [-3]: 'Eb', [-2]: 'Bb', [-1]: 'F',
  0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#',
}

function tag(block: string, name: string): string | null {
  return new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block)?.[1]?.trim() ?? null
}

export interface MusicXmlImportResult {
  melody: SongMelodyEvent[]
  bpm: number
  canonicalKey: string
  mode: MusicalMode
  timeSignature: { beats: number; beatUnit: number }
}

export function importMusicXml(xml: string): MusicXmlImportResult {
  if (!/<score-partwise[\s>]/i.test(xml)) throw new Error('MusicXML precisa usar score-partwise.')
  const divisions = Math.max(1, Number(tag(xml, 'divisions') ?? 1))
  const bpm = Math.max(1, Number(/<sound[^>]*tempo="([\d.]+)"/i.exec(xml)?.[1] ?? 120))
  const fifths = Number(tag(xml, 'fifths') ?? 0)
  const mode = tag(xml, 'mode') === 'minor' ? 'minor' : 'major'
  const beats = Math.max(1, Number(tag(xml, 'beats') ?? 4))
  const beatUnit = Math.max(1, Number(tag(xml, 'beat-type') ?? 4))
  const millisecondsPerBeat = 60_000 / bpm
  const melody: SongMelodyEvent[] = []
  let startBeat = 0
  const noteBlocks = xml.match(/<note(?:\s[^>]*)?>[\s\S]*?<\/note>/gi) ?? []
  for (const block of noteBlocks) {
    const durationBeats = Math.max(0.0625, Number(tag(block, 'duration') ?? divisions) / divisions)
    if (/<rest[\s/>]/i.test(block)) {
      startBeat += durationBeats
      continue
    }
    if (/<chord[\s/>]/i.test(block)) continue
    const step = tag(block, 'step')?.toUpperCase()
    const octave = Number(tag(block, 'octave'))
    const alter = Number(tag(block, 'alter') ?? 0)
    if (!step || STEP_TO_PITCH_CLASS[step] === undefined || !Number.isFinite(octave)) continue
    const midi = (octave + 1) * 12 + (STEP_TO_PITCH_CLASS[step] ?? 0) + alter
    const parts = midiToNoteParts(midi)
    melody.push({
      id: `musicxml-${melody.length}`,
      startMs: startBeat * millisecondsPerBeat,
      endMs: (startBeat + durationBeats) * millisecondsPerBeat,
      durationMs: durationBeats * millisecondsPerBeat,
      startBeat,
      durationBeats,
      midi,
      pitchClass: getPitchClass(midi),
      noteName: parts.noteName,
      octave: parts.octave,
      meanFrequency: midiToFrequency(midi),
      meanCents: 0,
      confidence: 1,
      source: 'musicxml',
    })
    startBeat += durationBeats
  }
  if (melody.length < 4) throw new Error('O MusicXML precisa conter ao menos quatro notas melódicas.')
  return { melody, bpm, canonicalKey: FIFTHS_TO_KEY[fifths] ?? 'C', mode, timeSignature: { beats, beatUnit } }
}
