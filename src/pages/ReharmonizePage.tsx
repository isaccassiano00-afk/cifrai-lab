import { useMemo, useState } from 'react'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { reharmonizeVersion } from '../music/reharmonization/reharmonizer'
import { saveSong } from '../storage/songStore'
import type { ReharmonizationLevel } from '../types/song'
import { appConfig } from '../config/appConfig'

const LEVELS: Array<{ value: ReharmonizationLevel; label: string }> = [
  { value: 'original', label: 'Original' }, { value: 'simplify', label: 'Simplificar' }, { value: 'light', label: 'Leve' },
  { value: 'worship', label: 'Worship' }, { value: 'gospel', label: 'Gospel' }, { value: 'advanced', label: 'Avançada' },
]

export function ReharmonizePage() {
  const library = useSongLibrary()
  const initialSongId = new URLSearchParams(window.location.search).get('song') ?? ''
  const [songId, setSongId] = useState(initialSongId)
  const [level, setLevel] = useState<ReharmonizationLevel>('light')
  const [message, setMessage] = useState<string | null>(null)
  const song = library.songs.find((item) => item.id === songId) ?? library.songs[0] ?? null
  const version = song?.versions[0] ?? null
  const suggestions = useMemo(() => version ? reharmonizeVersion(version, level) : [], [version, level])
  const grouped = version?.harmony.map((event) => ({ event, options: suggestions.filter((suggestion) => suggestion.eventId === event.id) })) ?? []

  if (!appConfig.features.reharmonizer) return <main><section className="panel empty-library"><h1>Rearmonizador<br /><em>desativado.</em></h1><p>A feature flag correspondente está desligada; biblioteca, reconhecimento e análise continuam disponíveis.</p></section></main>

  const save = async () => {
    if (!song || !version) return
    const harmony = version.harmony.map((event) => ({ ...event, chord: suggestions.find((suggestion) => suggestion.eventId === event.id)?.proposedChord ?? event.chord }))
    const saved = {
      id: `reharm-${crypto.randomUUID?.() ?? Date.now()}`,
      name: `${LEVELS.find((item) => item.value === level)?.label ?? level} · ${new Date().toLocaleDateString('pt-BR')}`,
      level,
      harmony,
      createdAt: new Date().toISOString(),
    }
    await saveSong({ ...song, savedReharmonizations: [...song.savedReharmonizations, saved] })
    await library.refresh()
    setMessage('Rearmonização salva na biblioteca local. Propostas CONFLICT não foram incluídas.')
  }

  return (
    <main>
      <section className="reharm-hero"><span className="phase-badge">Motor simbólico · Melody Guard</span><h1>Cor harmônica.<br /><em>Melodia primeiro.</em></h1><p>O motor gera alternativas determinísticas e elimina automaticamente propostas classificadas como conflito.</p></section>
      {message && <p className="success-message phase-message">{message}</p>}
      <section className="panel reharm-controls"><label>Música<select value={song?.id ?? ''} onChange={(event) => setSongId(event.target.value)}><option value="">Selecione</option>{library.songs.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><div className="level-buttons">{LEVELS.map((item) => <button className={level === item.value ? 'level-active' : ''} key={item.value} onClick={() => setLevel(item.value)}>{item.label}</button>)}</div></section>
      {!song || !version ? <section className="panel empty-library"><h2>Cadastre uma música com harmonia</h2><p>A rearmonização precisa de melodia, tonalidade e eventos harmônicos ancorados.</p></section> : (
        <>
          <section className="reharm-summary panel"><div><span>Música</span><strong>{song.title}</strong></div><div><span>Tom</span><strong>{version.canonicalKey}</strong></div><div><span>Nível</span><strong>{LEVELS.find((item) => item.value === level)?.label}</strong></div><div><span>Propostas válidas</span><strong>{suggestions.length}</strong></div></section>
          <section className="reharm-grid">{grouped.map(({ event, options }) => <article className="panel reharm-event" key={event.id}><div className="reharm-original"><span>Original</span><strong>{event.chord}</strong><small>eventos {event.startEventIndex + 1}–{event.endEventIndex + 1}</small></div><div className="reharm-options">{options.length ? options.map((option, index) => <div key={`${option.proposedChord}-${index}`}><strong>{option.proposedChord}</strong><span className={`guard-${option.guard.rating.toLowerCase()}`}>{option.guard.rating}</span><p>{option.explanation} {option.guard.reason}</p></div>) : <p className="empty-copy">Nenhuma alternativa passou pelo Melody Guard; acorde original preservado.</p>}</div></article>)}</section>
          <div className="admin-save"><button className="primary-cta" onClick={() => void save()}>SALVAR REARMONIZAÇÃO</button><p>CONFLICT nunca é aceito automaticamente.</p></div>
        </>
      )}
    </main>
  )
}
