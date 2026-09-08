import { useEffect, useRef, useState } from 'react'
import { appConfig } from '../config/appConfig'
import { useAudioAnalysis } from '../hooks/useAudioAnalysis'
import { useSongLibrary } from '../hooks/useSongLibrary'
import { importSongsFromJson } from '../library/importers/jsonSongImporter'
import { importMidi } from '../library/importers/midiImporter'
import { importMusicXml } from '../library/importers/musicXmlImporter'
import { createSong, createSections, melodyNotesToSongEvents, midiSequenceToSongEvents } from '../library/models/songFactory'
import { createTechnicalDataset } from '../library/testDataset'
import { midiToFrequency, midiToNoteParts, noteNameToMidi } from '../music/noteUtils'
import { getSong, saveSong, saveSongs } from '../storage/songStore'
import type { HarmonyEvent, SectionType, SongMelodyEvent } from '../types/song'

type InputMethod = 'manual' | 'file' | 'microphone'

function reflow(events: SongMelodyEvent[], bpm: number): SongMelodyEvent[] {
  const millisecondsPerBeat = 60_000 / Math.max(1, bpm)
  let startBeat = 0
  return events.map((event) => {
    const parts = midiToNoteParts(event.midi)
    const updated = {
      ...event,
      startBeat,
      startMs: startBeat * millisecondsPerBeat,
      durationMs: event.durationBeats * millisecondsPerBeat,
      endMs: (startBeat + event.durationBeats) * millisecondsPerBeat,
      pitchClass: ((event.midi % 12) + 12) % 12,
      noteName: parts.noteName,
      octave: parts.octave,
      meanFrequency: midiToFrequency(event.midi),
    }
    startBeat += event.durationBeats
    return updated
  })
}

function parseManual(text: string, bpm: number): SongMelodyEvent[] {
  const tokens = text.trim().split(/[\s,|]+/).filter(Boolean)
  const midi: number[] = []
  const durations: number[] = []
  tokens.forEach((token) => {
    const [note, duration] = token.split(':')
    midi.push(noteNameToMidi(note ?? ''))
    durations.push(Math.max(0.0625, Number(duration ?? 1)))
  })
  return midiSequenceToSongEvents(midi, durations, bpm, 'manual')
}

function parseSections(text: string, events: SongMelodyEvent[]) {
  const definitions = text.split(';').flatMap((token) => {
    const match = /^\s*([^:]+):(\d+)-(\d+)\s*$/.exec(token)
    if (!match) return []
    const name = match[1]?.trim() ?? 'Seção'
    const normalized = name.toLocaleLowerCase('en')
    const type: SectionType = normalized.includes('chorus') || normalized.includes('refr') ? 'chorus'
      : normalized.includes('verse') || normalized.includes('vers') ? 'verse'
        : normalized.includes('intro') ? 'intro' : normalized.includes('bridge') || normalized.includes('ponte') ? 'bridge'
          : normalized.includes('outro') || normalized.includes('final') ? 'outro' : 'other'
    return [{ name, type, startEventIndex: Number(match[2]), endEventIndex: Number(match[3]) }]
  })
  const totalBeats = events.reduce((maximum, event) => Math.max(maximum, event.startBeat + event.durationBeats), 0)
  return createSections(events.length, totalBeats, definitions)
}

function parseHarmony(text: string, eventCount: number): HarmonyEvent[] {
  const chords = text.split(/[|,]+/).map((item) => item.trim()).filter(Boolean)
  if (!chords.length) return []
  return chords.map((chord, index) => {
    const startEventIndex = Math.floor(index * eventCount / chords.length)
    const endEventIndex = Math.max(startEventIndex, Math.floor((index + 1) * eventCount / chords.length) - 1)
    return {
      id: `harmony-${crypto.randomUUID?.() ?? `${Date.now()}-${index}`}`,
      chord,
      startBeat: startEventIndex,
      durationBeats: Math.max(1, endEventIndex - startEventIndex + 1),
      startEventIndex,
      endEventIndex,
    }
  })
}

async function previewMelody(events: SongMelodyEvent[]): Promise<void> {
  const context = new AudioContext()
  await context.resume()
  let cursor = context.currentTime + 0.05
  events.slice(0, 64).forEach((event) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = midiToFrequency(event.midi)
    gain.gain.setValueAtTime(0.0001, cursor)
    gain.gain.exponentialRampToValueAtTime(0.12, cursor + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, cursor + Math.max(0.08, event.durationMs / 1000 * 0.88))
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(cursor)
    oscillator.stop(cursor + Math.max(0.1, event.durationMs / 1000))
    cursor += Math.max(0.1, event.durationMs / 1000)
  })
  window.setTimeout(() => { void context.close() }, Math.max(300, (cursor - context.currentTime + 0.2) * 1000))
}

export function AdminLibraryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const analysis = useAudioAnalysis()
  const library = useSongLibrary()
  const [unlocked, setUnlocked] = useState(!appConfig.adminAccessCode || sessionStorage.getItem('cifrai-admin') === 'open')
  const [accessCode, setAccessCode] = useState('')
  const [method, setMethod] = useState<InputMethod>('manual')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [composer, setComposer] = useState('')
  const [canonicalKey, setCanonicalKey] = useState('C')
  const [mode, setMode] = useState<'major' | 'minor'>('major')
  const [bpm, setBpm] = useState(90)
  const [beats, setBeats] = useState(4)
  const [beatUnit, setBeatUnit] = useState(4)
  const [license, setLicense] = useState('Conteúdo próprio fornecido pelo usuário')
  const [manual, setManual] = useState('C4:1 D4:1 E4:1 G4:2 E4:1 D4:1 C4:2')
  const [harmonyText, setHarmonyText] = useState('C | G/B | Am7 | F')
  const [sectionsText, setSectionsText] = useState('Verse:0-3; Chorus:4-7')
  const [events, setEvents] = useState<SongMelodyEvent[]>([])
  const [validated, setValidated] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const saveInFlight = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const stopAnalysis = analysis.stop
  useEffect(() => () => { void stopAnalysis() }, [stopAnalysis])

  if (!unlocked) return (
    <main><section className="admin-gate panel"><p className="eyebrow">Área administrativa local</p><h1>Biblioteca<br /><em>restrita.</em></h1><p>Este gate reduz acesso casual; não substitui autenticação de servidor.</p><input type="password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="Código de acesso" /><button className="button-secondary" onClick={() => {
      if (accessCode === appConfig.adminAccessCode) { sessionStorage.setItem('cifrai-admin', 'open'); setUnlocked(true) }
      else setError('Código inválido.')
    }}>Entrar</button>{error && <p className="error-message">{error}</p>}</section></main>
  )

  const generateManual = () => {
    try { setEvents(parseManual(manual, bpm)); setError(null); setMessage('Sequência manual convertida para eventos musicais.') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Sequência manual inválida.') }
  }
  const startCapture = async () => { analysis.reset(); setCapturing(true); setError(null); setCapturing(await analysis.start()) }
  const finishCapture = async () => {
    const notes = [...analysis.recentNotes]
    await analysis.stop()
    setCapturing(false)
    const converted = melodyNotesToSongEvents(notes, bpm)
    setEvents(converted)
    if (converted.length < 4) setError('Capture pelo menos quatro eventos estáveis.')
    else setMessage(`${converted.length} eventos capturados; revise antes de validar.`)
  }
  const importFile = async (file: File) => {
    setError(null); setMessage(null)
    try {
      const extension = file.name.split('.').at(-1)?.toLowerCase()
      if (extension === 'json') {
        const songs = importSongsFromJson(await file.text())
        await saveSongs(songs)
        const refreshed = await library.refresh()
        setMessage(`${songs.length} música(s) importada(s) neste dispositivo.${refreshed ? '' : ' A listagem não pôde ser atualizada; tente abrir a biblioteca novamente.'}`)
        return
      }
      if (extension === 'mid' || extension === 'midi') {
        const result = importMidi(await file.arrayBuffer())
        setEvents(result.melody); setBpm(Math.round(result.bpm)); setBeats(result.timeSignature.beats); setBeatUnit(result.timeSignature.beatUnit)
        setMessage(`${result.melody.length} notas MIDI importadas de ${result.trackCount} track(s). Sobreposições polifônicas foram reduzidas à voz superior.`); return
      }
      if (extension === 'xml' || extension === 'musicxml') {
        const result = importMusicXml(await file.text())
        setEvents(result.melody); setBpm(Math.round(result.bpm)); setCanonicalKey(result.canonicalKey); setMode(result.mode); setBeats(result.timeSignature.beats); setBeatUnit(result.timeSignature.beatUnit)
        setMessage(`${result.melody.length} notas MusicXML importadas.`); return
      }
      throw new Error('Formato aceito: JSON, MIDI .mid/.midi ou MusicXML não compactado.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Falha ao importar arquivo.') }
  }
  const updateEvent = (index: number, patch: Partial<SongMelodyEvent>) => {
    setEvents((current) => reflow(current.map((event, position) => position === index ? { ...event, ...patch } : event), bpm))
    setValidated(false)
  }
  const save = async () => {
    if (saveInFlight.current) return
    saveInFlight.current = true
    setSaving(true); setError(null); setMessage(null)
    try {
      const arranged = reflow(events, bpm)
      const sections = parseSections(sectionsText, arranged)
      const harmony = parseHarmony(harmonyText, arranged.length).map((event) => ({
        ...event,
        startBeat: arranged[event.startEventIndex]?.startBeat ?? event.startBeat,
        durationBeats: arranged.slice(event.startEventIndex, event.endEventIndex + 1).reduce((sum, item) => sum + item.durationBeats, 0),
        sectionId: sections.find((section) => event.startEventIndex >= section.startEventIndex && event.startEventIndex <= section.endEventIndex)?.id,
      }))
      const song = createSong({ title, artist, composer, canonicalKey, mode, bpmReference: bpm, timeSignature: { beats, beatUnit }, melody: arranged, harmony, sections, source: 'user', license, validated })
      await saveSong(song)
      const persisted = await getSong(song.id)
      if (!persisted) throw new Error('A gravação no IndexedDB não pôde ser confirmada.')
      const refreshed = await library.refresh()
      setMessage(`“${song.title}” salva e confirmada neste dispositivo com ${arranged.length} eventos.${refreshed ? '' : ' A listagem não pôde ser atualizada; tente abrir a biblioteca novamente.'}`)
      setTitle('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a música.') }
    finally { saveInFlight.current = false; setSaving(false) }
  }

  const loadDataset = async () => {
    setError(null); setMessage(null)
    try {
      await saveSongs(createTechnicalDataset())
      const refreshed = await library.refresh()
      setMessage(`Dataset técnico CC0 salvo neste dispositivo.${refreshed ? '' : ' A listagem não pôde ser atualizada.'}`)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o dataset técnico.') }
  }

  return (
    <main>
      <section className="admin-heading"><span className="phase-badge">Administrador musical</span><h1>Construa a referência.<br /><em>Revise a evidência.</em></h1><p>Conteúdo extraído automaticamente só participa do reconhecimento quando marcado como revisado.</p></section>
      {message && <p className="success-message phase-message" role="status">{message}</p>}
      {error && <p className="error-message phase-message" role="alert">{error}</p>}
      {analysis.error && <p className="error-message phase-message" role="alert">Captura de áudio: {analysis.error}</p>}
      {library.error && <p className="error-message" role="alert">Biblioteca local: {library.error}</p>}
      <section className="admin-layout">
        <div className="panel metadata-form">
          <p className="eyebrow">Song</p><h2>Metadados e proveniência</h2>
          <label>Título<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label>Artista<input value={artist} onChange={(event) => setArtist(event.target.value)} /></label>
          <label>Compositor<input value={composer} onChange={(event) => setComposer(event.target.value)} /></label>
          <div className="form-row"><label>Tom canônico<input value={canonicalKey} onChange={(event) => setCanonicalKey(event.target.value)} /></label><label>Modo<select value={mode} onChange={(event) => setMode(event.target.value as 'major' | 'minor')}><option value="major">Maior</option><option value="minor">Menor</option></select></label></div>
          <div className="form-row"><label>BPM<input type="number" min="30" max="260" value={bpm} onChange={(event) => { setBpm(Number(event.target.value)); setEvents((current) => reflow(current, Number(event.target.value))) }} /></label><label>Compasso<input value={`${beats}/${beatUnit}`} onChange={(event) => { const [top, bottom] = event.target.value.split('/').map(Number); if (top) setBeats(top); if (bottom) setBeatUnit(bottom) }} /></label></div>
          <label>Licença/proveniência<input value={license} onChange={(event) => setLicense(event.target.value)} /></label>
        </div>
        <div className="panel import-panel">
          <p className="eyebrow">Fonte da melodia</p><div className="method-tabs"><button className={method === 'manual' ? 'tab-active' : ''} onClick={() => setMethod('manual')}>Manual</button><button className={method === 'file' ? 'tab-active' : ''} onClick={() => setMethod('file')}>MIDI / MusicXML</button><button className={method === 'microphone' ? 'tab-active' : ''} onClick={() => setMethod('microphone')}>Microfone</button></div>
          {method === 'manual' && <><label>Notas no formato Nota:Duração em beats<textarea value={manual} onChange={(event) => setManual(event.target.value)} /></label><button className="button-secondary wide-button" onClick={generateManual}>Gerar eventos</button></>}
          {method === 'file' && <><input ref={fileRef} type="file" hidden accept=".json,.mid,.midi,.xml,.musicxml" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = '' }} /><button className="button-secondary wide-button" onClick={() => fileRef.current?.click()}>Importar arquivo</button><p>MIDI monofônico, MusicXML score-partwise não compactado ou JSON do projeto.</p></>}
          {method === 'microphone' && <>{capturing ? <button className="button-danger wide-button" onClick={() => void finishCapture()}>Finalizar captura</button> : <button className="microphone-button" onClick={() => void startCapture()}>Gravar melodia</button>}<p>Áudio não é salvo; revise notas e oitavas abaixo.</p></>}
          <button className="button-quiet wide-button dataset-button" onClick={() => void loadDataset()}>Carregar dataset técnico</button>
        </div>
      </section>
      <section className="panel melody-editor">
        <div className="section-heading"><div><p className="eyebrow">SongVersion · editor</p><h2>Melodia musical</h2></div><span>{events.length} eventos</span></div>
        <div className="editor-actions"><button className="button-quiet" disabled={!events.length} onClick={() => void previewMelody(events)}>Ouvir representação</button><button className="button-quiet" disabled={!events.length} onClick={() => setEvents((current) => reflow(current.map((event) => ({ ...event, midi: event.midi - 1 })), bpm))}>−1 semitom</button><button className="button-quiet" disabled={!events.length} onClick={() => setEvents((current) => reflow(current.map((event) => ({ ...event, midi: event.midi + 1 })), bpm))}>+1 semitom</button><button className="button-quiet" onClick={() => setEvents((current) => reflow([...current, ...midiSequenceToSongEvents([60], [1], bpm)], bpm))}>Adicionar nota</button></div>
        {!events.length ? <p className="empty-copy">Importe, grave ou digite uma melodia.</p> : <div className="melody-event-table">{events.map((event, index) => <div key={event.id}><span>{index + 1}</span><label>Nota<input value={`${event.noteName}${event.octave}`} onChange={(change) => { try { updateEvent(index, { midi: noteNameToMidi(change.target.value) }) } catch { /* mantém último valor válido */ } }} /></label><label>Duração<input type="number" min="0.0625" step="0.25" value={event.durationBeats} onChange={(change) => updateEvent(index, { durationBeats: Math.max(0.0625, Number(change.target.value)) })} /></label><small>{event.source} · {Math.round(event.confidence * 100)}%</small><button aria-label={`Excluir nota ${index + 1}`} onClick={() => setEvents((current) => reflow(current.filter((_, position) => position !== index), bpm))}>×</button></div>)}</div>}
      </section>
      <section className="admin-layout harmony-editor-grid">
        <div className="panel metadata-form"><p className="eyebrow">Harmony timeline</p><h2>Progressão</h2><label>Acordes separados por |<textarea value={harmonyText} onChange={(event) => setHarmonyText(event.target.value)} /></label><p>Os acordes são ancorados proporcionalmente aos eventos melódicos, nunca à letra.</p></div>
        <div className="panel metadata-form"><p className="eyebrow">Sections</p><h2>Estrutura</h2><label>Nome:início-fim; …<textarea value={sectionsText} onChange={(event) => setSectionsText(event.target.value)} /></label><label className="validation-check"><input type="checkbox" checked={validated} onChange={(event) => setValidated(event.target.checked)} /> Revisei melodia, oitava, duração, tom, harmonia e estrutura.</label></div>
      </section>
      <div className="admin-save"><button className="primary-cta" disabled={saving || !title.trim() || events.length < 4} onClick={() => void save()}>{saving ? 'SALVANDO…' : 'SALVAR MÚSICA'}</button><button className="button-quiet" onClick={() => onNavigate('/library')}>Abrir biblioteca ({library.songs.length})</button><p>Salva apenas neste dispositivo (IndexedDB).</p></div>
    </main>
  )
}
