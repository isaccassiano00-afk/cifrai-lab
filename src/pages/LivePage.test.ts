import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTechnicalDataset } from '../library/testDataset'
import { LivePage } from './LivePage'
import type { Song } from '../types/song'

const state = vi.hoisted(() => ({ songs: [] as Song[] }))
vi.mock('../hooks/useSongLibrary', () => ({ useSongLibrary: () => ({ songs: state.songs }) }))
vi.mock('../hooks/useAudioAnalysis', () => ({ useAudioAnalysis: () => ({ recentNotes: [], error: null, start: vi.fn(), stop: vi.fn(), reset: vi.fn() }) }))
vi.mock('../config/appConfig', () => ({ appConfig: { features: { liveTracking: true, transpositionKey: true } } }))

beforeEach(() => { state.songs = createTechnicalDataset() })
afterEach(() => vi.unstubAllGlobals())

function render(search: string): string {
  vi.stubGlobal('window', { location: { search } })
  return renderToStaticMarkup(createElement(LivePage, { onNavigate: vi.fn() }))
}

describe('cifra recebe o tom reconhecido antes do acompanhamento', () => {
  it('abre a cifra e slash chords no tom transmitido sem qualquer nova nota', () => {
    const markup = render('?song=technical-song-c&version=technical-version-c&transpose=2')
    expect(markup).toContain('<strong>D</strong>')
    expect(markup).toContain('Tom recebido do reconhecimento')
    expect(markup).toContain('>A/C#</span>')
    expect(markup).toContain('>Bm7</span>')
    expect(markup).toContain('Procurando posição')
  })

  it.each(['', '&transpose=NaN', '&transpose=2.5', '&transpose=999', '&transpose='])('usa referência quando não há transposição válida: %s', (suffix) => {
    const markup = render(`?song=technical-song-c&version=technical-version-c${suffix}`)
    expect(markup).toContain('<strong>C</strong>')
    expect(markup).toContain('Tom de referência')
    expect(markup).not.toContain('Tom recebido do reconhecimento')
  })

  it('aceita transposição negativa e não deduz identidade de parâmetros inexistentes', () => {
    expect(render('?song=technical-song-c&version=technical-version-c&transpose=-2')).toContain('<strong>Bb</strong>')
    const missingSong = render('?song=nao-cadastrada&transpose=2')
    const missingVersion = render('?song=technical-song-c&version=nao-cadastrada&transpose=2')
    for (const markup of [missingSong, missingVersion]) {
      expect(markup).toContain('sem referência')
      expect(markup).not.toContain('Sequência técnica C')
    }
  })
})
