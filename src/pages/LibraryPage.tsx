import { useMemo, useState } from 'react'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { deleteSong, listExperimentalSessions, saveSong } from '../storage/songStore'
import type { Song } from '../types/song'
import { downloadJson } from '../utils/download'

export function LibraryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const library = useSongLibrary()
  const [search, setSearch] = useState('')
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    if (!query) return library.songs
    return library.songs.filter((song) => [song.title, song.artist, song.composer, song.canonicalKey]
      .some((value) => value?.toLocaleLowerCase('pt-BR').includes(query)))
  }, [library.songs, search])

  const toggleOffline = async (song: Song) => {
    await saveSong({ ...song, offlineAvailable: !song.offlineAvailable })
    await library.refresh()
  }
  const remove = async (song: Song) => {
    if (!window.confirm(`Excluir “${song.title}” e suas versões deste dispositivo?`)) return
    await deleteSong(song.id)
    await library.refresh()
  }
  const exportMetrics = async () => {
    downloadJson('cifrai-lab-experimental-metrics.json', await listExperimentalSessions())
  }

  return (
    <main>
      <section className="library-hero">
        <div><span className="phase-badge">Banco musical local</span><h1>Biblioteca<br /><em>com proveniência.</em></h1><p>Salva apenas neste dispositivo (IndexedDB). Exporte o JSON para manter uma cópia transferível.</p></div>
        <div className="library-toolbar panel">
          <label htmlFor="library-search">Buscar música, artista, compositor ou tom</label>
          <input id="library-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar…" />
          <div><button className="button-secondary" onClick={() => onNavigate('/admin/library')}>Cadastrar música</button><button className="button-quiet" disabled={!library.songs.length} onClick={() => downloadJson('cifrai-lab-songs.json', library.songs)}>Exportar músicas</button><button className="button-quiet" onClick={() => void exportMetrics()}>Exportar métricas locais</button></div>
        </div>
      </section>
      {library.error && <p className="error-message">{library.error}</p>}
      {!filtered.length ? <section className="panel empty-library"><h2>Nenhuma música encontrada</h2><p>Cadastre conteúdo próprio/licenciado ou carregue o dataset técnico.</p></section> : (
        <section className="song-grid">
          {filtered.map((song) => {
            const version = song.versions[0]
            return (
              <article className="panel song-card" key={song.id}>
                <div className="song-card-top"><span>{song.metadata.source}</span><span>{version?.validated ? 'revisada' : 'não validada'}</span></div>
                <h2>{song.title}</h2><p>{song.artist ?? 'Sem artista'} · {song.composer ?? 'Compositor não informado'}</p>
                <dl><div><dt>Tom</dt><dd>{song.canonicalKey} {song.mode === 'minor' ? 'menor' : 'maior'}</dd></div><div><dt>BPM</dt><dd>{song.bpmReference}</dd></div><div><dt>Versões</dt><dd>{song.versions.length}</dd></div><div><dt>Melodia</dt><dd>{version?.melody.length ?? 0} eventos</dd></div><div><dt>Harmonia</dt><dd>{version?.harmony.length ?? 0} eventos</dd></div><div><dt>Rearmonizações</dt><dd>{song.savedReharmonizations.length}</dd></div></dl>
                <div className="song-card-actions">
                  <button className="button-secondary" disabled={!version?.validated} onClick={() => onNavigate(`/live?song=${song.id}&version=${version?.id ?? ''}`)}>Live</button>
                  <button className="button-quiet" onClick={() => onNavigate(`/reharmonize?song=${song.id}`)}>Rearmonizar</button>
                  <button className="button-quiet" onClick={() => void toggleOffline(song)}>{song.offlineAvailable ? 'Disponível offline' : 'Disponibilizar offline'}</button>
                  <button className="button-quiet" onClick={() => void remove(song)}>Excluir</button>
                </div>
                <small>{song.metadata.license ?? 'Licença/proveniência não informada'}</small>
              </article>
            )
          })}
        </section>
      )}
    </main>
  )
}
