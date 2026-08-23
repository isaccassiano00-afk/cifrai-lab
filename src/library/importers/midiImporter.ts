import { getPitchClass, midiToFrequency, midiToNoteParts } from '../../music/noteUtils'
import type { SongMelodyEvent } from '../../types/song'

interface ParsedNote {
  midi: number
  startTick: number
  endTick: number
  velocity: number
}

class MidiReader {
  offset = 0
  constructor(readonly bytes: Uint8Array) {}
  byte(): number { return this.bytes[this.offset++] ?? 0 }
  uint16(): number { return this.byte() * 256 + this.byte() }
  uint32(): number { return this.byte() * 0x1000000 + this.byte() * 0x10000 + this.byte() * 0x100 + this.byte() }
  text(length: number): string { return String.fromCharCode(...this.bytes.slice(this.offset, this.offset += length)) }
  skip(length: number): void { this.offset += length }
  variable(): number {
    let value = 0
    for (let count = 0; count < 4; count += 1) {
      const current = this.byte()
      value = (value << 7) | (current & 0x7f)
      if (!(current & 0x80)) return value
    }
    throw new Error('MIDI contém valor variável inválido.')
  }
}

function parseTrack(bytes: Uint8Array): { notes: ParsedNote[]; tempoBpm: number | null } {
  const reader = new MidiReader(bytes)
  const active = new Map<string, Array<{ tick: number; velocity: number }>>()
  const notes: ParsedNote[] = []
  let tick = 0
  let runningStatus = 0
  let tempoBpm: number | null = null
  while (reader.offset < bytes.length) {
    tick += reader.variable()
    let status = reader.byte()
    let firstData: number | null = null
    if (status < 0x80) {
      if (!runningStatus) throw new Error('MIDI usa running status sem evento anterior.')
      firstData = status
      status = runningStatus
    } else if (status < 0xf0) {
      runningStatus = status
    }
    if (status === 0xff) {
      const type = reader.byte()
      const length = reader.variable()
      if (type === 0x51 && length === 3) {
        const microseconds = reader.byte() * 0x10000 + reader.byte() * 0x100 + reader.byte()
        tempoBpm = microseconds > 0 ? 60_000_000 / microseconds : tempoBpm
      } else {
        reader.skip(length)
      }
      continue
    }
    if (status === 0xf0 || status === 0xf7) {
      reader.skip(reader.variable())
      continue
    }
    const command = status & 0xf0
    const channel = status & 0x0f
    const data1 = firstData ?? reader.byte()
    const data2 = command === 0xc0 || command === 0xd0 ? 0 : reader.byte()
    if (command === 0x90 && data2 > 0) {
      const key = `${channel}:${data1}`
      const stack = active.get(key) ?? []
      stack.push({ tick, velocity: data2 })
      active.set(key, stack)
    } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
      const key = `${channel}:${data1}`
      const stack = active.get(key)
      const started = stack?.shift()
      if (started && tick > started.tick) notes.push({ midi: data1, startTick: started.tick, endTick: tick, velocity: started.velocity })
    }
  }
  return { notes, tempoBpm }
}

export interface MidiImportResult {
  melody: SongMelodyEvent[]
  bpm: number
  timeSignature: { beats: number; beatUnit: number }
  trackCount: number
}

export function importMidi(buffer: ArrayBuffer): MidiImportResult {
  const reader = new MidiReader(new Uint8Array(buffer))
  if (reader.text(4) !== 'MThd') throw new Error('Arquivo MIDI sem cabeçalho MThd.')
  const headerLength = reader.uint32()
  if (headerLength < 6) throw new Error('Cabeçalho MIDI inválido.')
  const format = reader.uint16()
  const trackCount = reader.uint16()
  const division = reader.uint16()
  if (division & 0x8000) throw new Error('MIDI com divisão SMPTE ainda não é suportado.')
  if (![0, 1].includes(format) || !trackCount || !division) throw new Error('Formato MIDI não suportado.')
  reader.skip(headerLength - 6)
  const parsed: ParsedNote[] = []
  let bpm = 120
  for (let track = 0; track < trackCount; track += 1) {
    if (reader.text(4) !== 'MTrk') throw new Error(`Track ${track + 1} sem cabeçalho MTrk.`)
    const length = reader.uint32()
    const trackResult = parseTrack(reader.bytes.slice(reader.offset, reader.offset + length))
    reader.skip(length)
    parsed.push(...trackResult.notes)
    if (trackResult.tempoBpm) bpm = trackResult.tempoBpm
  }
  parsed.sort((left, right) => left.startTick - right.startTick || right.midi - left.midi)
  const monophonic: ParsedNote[] = []
  for (const note of parsed) {
    const previous = monophonic.at(-1)
    if (previous && note.startTick < previous.endTick) {
      if (note.startTick === previous.startTick && note.midi > previous.midi) monophonic[monophonic.length - 1] = note
      continue
    }
    monophonic.push(note)
  }
  if (monophonic.length < 4) throw new Error('O MIDI precisa conter ao menos quatro notas melódicas monofônicas.')
  const millisecondsPerBeat = 60_000 / bpm
  const originTick = monophonic[0]?.startTick ?? 0
  const melody = monophonic.map((note, index): SongMelodyEvent => {
    const startBeat = (note.startTick - originTick) / division
    const durationBeats = (note.endTick - note.startTick) / division
    const parts = midiToNoteParts(note.midi)
    return {
      id: `midi-${index}-${note.startTick}`,
      startMs: startBeat * millisecondsPerBeat,
      endMs: (startBeat + durationBeats) * millisecondsPerBeat,
      durationMs: durationBeats * millisecondsPerBeat,
      startBeat,
      durationBeats,
      midi: note.midi,
      pitchClass: getPitchClass(note.midi),
      noteName: parts.noteName,
      octave: parts.octave,
      meanFrequency: midiToFrequency(note.midi),
      meanCents: 0,
      confidence: Math.max(0.5, note.velocity / 127),
      source: 'midi',
    }
  })
  return { melody, bpm, timeSignature: { beats: 4, beatUnit: 4 }, trackCount }
}
