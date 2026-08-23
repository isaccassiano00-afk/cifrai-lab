import { describe, expect, it } from 'vitest'
import { importMidi } from './midiImporter'
import { importMusicXml } from './musicXmlImporter'

function midiFixture(): ArrayBuffer {
  const track = [
    0x00, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 0,
    0x00, 0x90, 62, 100, 0x83, 0x60, 0x80, 62, 0,
    0x00, 0x90, 64, 100, 0x83, 0x60, 0x80, 64, 0,
    0x00, 0x90, 65, 100, 0x83, 0x60, 0x80, 65, 0,
    0x00, 0xff, 0x2f, 0x00,
  ]
  const bytes = [
    0x4d,0x54,0x68,0x64, 0,0,0,6, 0,0, 0,1, 0x01,0xe0,
    0x4d,0x54,0x72,0x6b, 0,0,0,track.length, ...track,
  ]
  return Uint8Array.from(bytes).buffer
}

describe('importadores musicais', () => {
  it('importa MIDI monofônico', () => {
    const result = importMidi(midiFixture())
    expect(result.melody.map((event) => event.midi)).toEqual([60, 62, 64, 65])
    expect(result.melody[0]?.durationBeats).toBe(1)
  })

  it('importa MusicXML score-partwise', () => {
    const xml = `<?xml version="1.0"?><score-partwise><part><measure><attributes><divisions>2</divisions><key><fifths>-2</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${['C','D','E','F'].map((step) => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>2</duration></note>`).join('')}</measure></part></score-partwise>`
    const result = importMusicXml(xml)
    expect(result.melody.map((event) => event.midi)).toEqual([60, 62, 64, 65])
    expect(result.canonicalKey).toBe('Bb')
  })
})
