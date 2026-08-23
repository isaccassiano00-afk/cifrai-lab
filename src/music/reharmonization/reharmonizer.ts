import type {
  HarmonyEvent,
  MelodyGuardRating,
  ReharmonizationLevel,
  SongMelodyEvent,
  SongVersion,
} from '../../types/song'
import { chordPitchClasses, parseChord, pitchClassName, preferFlatsForKey } from '../harmony/chordParser'

export interface GuardResult {
  rating: MelodyGuardRating
  melodyPitchClasses: number[]
  chordPitchClasses: number[]
  reason: string
}

export interface ReharmonizationSuggestion {
  eventId: string
  originalChord: string
  proposedChord: string
  level: ReharmonizationLevel
  guard: GuardResult
  explanation: string
}

function unique(values: number[]): number[] {
  return [...new Set(values)]
}

export function evaluateMelodyGuard(chord: string, melody: SongMelodyEvent[]): GuardResult {
  const chordTones = chordPitchClasses(chord)
  const melodyTones = unique(melody.map((event) => event.pitchClass))
  if (!melodyTones.length) return { rating: 'TENSION', melodyPitchClasses: [], chordPitchClasses: chordTones, reason: 'Sem nota melódica suficiente neste evento.' }
  let tension = false
  for (const pitchClass of melodyTones) {
    if (chordTones.includes(pitchClass)) continue
    const nearest = Math.min(...chordTones.map((tone) => Math.min((pitchClass - tone + 12) % 12, (tone - pitchClass + 12) % 12)))
    if (nearest <= 1) {
      return {
        rating: 'CONFLICT', melodyPitchClasses: melodyTones, chordPitchClasses: chordTones,
        reason: 'Há nota melódica a um semitom de uma nota estrutural do acorde.',
      }
    }
    tension = true
  }
  return {
    rating: tension ? 'TENSION' : 'SAFE',
    melodyPitchClasses: melodyTones,
    chordPitchClasses: chordTones,
    reason: tension ? 'A melodia usa extensões não estruturais, mas sem conflito de semitom direto.' : 'As notas relevantes pertencem ao acorde.',
  }
}

function simplified(symbol: string): string {
  const parsed = parseChord(symbol)
  const minor = parsed.suffix.startsWith('m') && !parsed.suffix.startsWith('maj')
  return `${parsed.root}${minor ? 'm' : ''}`
}

function proposals(symbol: string, level: ReharmonizationLevel, key: string): Array<{ chord: string; explanation: string }> {
  const parsed = parseChord(symbol)
  const root = parsed.root
  const minor = parsed.suffix.startsWith('m') && !parsed.suffix.startsWith('maj')
  const flat = preferFlatsForKey(key)
  const tritone = pitchClassName(parsed.rootPitchClass + 6, flat)
  if (level === 'original') return [{ chord: symbol, explanation: 'Harmonia original preservada.' }]
  if (level === 'simplify') return [{ chord: simplified(symbol), explanation: 'Extensões e baixo invertido removidos.' }]
  if (level === 'light') return [
    { chord: symbol, explanation: 'Acorde original como opção segura.' },
    { chord: `${root}${minor ? 'm7' : 'add9'}`, explanation: 'Extensão leve, condicionada pela melodia.' },
  ]
  if (level === 'worship') return [
    { chord: `${root}${minor ? 'm7' : 'sus2'}`, explanation: 'Cor aberta com movimento interno reduzido.' },
    { chord: `${root}${minor ? 'm(add9)' : 'add9'}`, explanation: 'Textura aberta típica, sujeita ao Melody Guard.' },
  ]
  if (level === 'gospel') return [
    { chord: `${root}${minor ? 'm9' : '7(9)'}`, explanation: 'Extensão funcional para condução gospel.' },
    { chord: `${root}${minor ? 'm7' : '6/9'}`, explanation: 'Alternativa colorida com notas comuns.' },
  ]
  return [
    { chord: `${root}${minor ? 'm9' : 'maj9'}`, explanation: 'Extensão avançada preservando a fundamental.' },
    { chord: `${tritone}7`, explanation: 'Substituição por trítono; exige validação melódica e funcional.' },
    { chord: `${pitchClassName(parsed.rootPitchClass + 1, flat)}dim7`, explanation: 'Diminuto de passagem cromático.' },
  ]
}

function melodyForHarmony(version: SongVersion, harmony: HarmonyEvent): SongMelodyEvent[] {
  return version.melody.filter((_, index) => index >= harmony.startEventIndex && index <= harmony.endEventIndex)
}

export function reharmonizeVersion(version: SongVersion, level: ReharmonizationLevel): ReharmonizationSuggestion[] {
  return version.harmony.flatMap((event) => proposals(event.chord, level, version.canonicalKey).map((proposal) => {
    const guard = evaluateMelodyGuard(proposal.chord, melodyForHarmony(version, event))
    return {
      eventId: event.id,
      originalChord: event.chord,
      proposedChord: proposal.chord,
      level,
      guard,
      explanation: proposal.explanation,
    }
  })).filter((suggestion) => suggestion.guard.rating !== 'CONFLICT')
}
