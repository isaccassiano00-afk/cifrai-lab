import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSong, midiSequenceToSongEvents } from '../library/models/songFactory'
import { openCifraiDatabase } from './database'
import { getSong, listSongs, saveSong } from './songStore'

vi.mock('./database', async (importOriginal) => ({
  ...await importOriginal<typeof import('./database')>(), openCifraiDatabase: vi.fn(),
}))

/** Minimal boundary double: these tests verify transaction lifecycle, not a browser's IndexedDB implementation. */
function databaseDouble(writeOutcome: 'complete' | 'abort' | 'error' | 'throw' = 'complete', readError = false) {
  const values = new Map<string, unknown>()
  const close = vi.fn()
  let completeWrite: (() => void) | undefined
  const database = {
    close,
    transaction: (_store: string, mode: IDBTransactionMode) => {
      const transaction = {
        error: null as Error | null,
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        onerror: null as (() => void) | null,
        abort: () => queueMicrotask(() => transaction.onabort?.()),
        objectStore: () => ({
          put: (value: { id: string }) => {
            if (writeOutcome === 'throw') throw new Error('Falha síncrona em put')
            completeWrite = () => {
              if (writeOutcome === 'abort') transaction.onabort?.()
              else if (writeOutcome === 'error') { transaction.error = new Error('Quota excedida'); transaction.onerror?.() }
              else { values.set(value.id, structuredClone(value)); transaction.oncomplete?.() }
            }
          },
          get: (id: string) => requestFor(values.get(id)),
          getAll: () => requestFor([...values.values()]),
        }),
      }
      if (mode === 'readonly' && readError) transaction.error = new Error('Falha de leitura')
      return transaction
    },
  }
  function requestFor(value: unknown) {
    const request = { result: structuredClone(value), error: readError ? new Error('Falha de leitura') : null,
      onsuccess: null as (() => void) | null, onerror: null as (() => void) | null }
    queueMicrotask(() => { if (readError) request.onerror?.(); else request.onsuccess?.() })
    return request
  }
  vi.mocked(openCifraiDatabase).mockResolvedValue(database as unknown as IDBDatabase)
  return { close, complete: () => completeWrite?.() }
}

const songFixture = () => createSong({ title: 'Persistência local', canonicalKey: 'C', mode: 'major', bpmReference: 90,
  melody: midiSequenceToSongEvents([60, 62, 64, 67], [1, 1, 1, 1], 90), source: 'user' })

afterEach(() => vi.clearAllMocks())

describe('persistência e confirmação da biblioteca local', () => {
  it('só confirma após commit, lê o registro e o inclui na listagem', async () => {
    const database = databaseDouble()
    const song = songFixture()
    let settled = false
    const saving = saveSong(song).then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    expect(database.close).not.toHaveBeenCalled()
    database.complete()
    await saving
    expect(settled).toBe(true)
    expect(await getSong(song.id)).toMatchObject({ id: song.id, title: song.title })
    expect((await listSongs()).map((stored) => stored.id)).toContain(song.id)
    expect(database.close).toHaveBeenCalledTimes(3)
  })

  it.each(['abort', 'error'] as const)('encerra conexão e rejeita %s sem falso sucesso', async (outcome) => {
    const database = databaseDouble(outcome)
    const saving = saveSong(songFixture())
    const rejection = expect(saving).rejects.toThrow(outcome === 'abort' ? 'cancelada' : 'Quota excedida')
    await Promise.resolve()
    database.complete()
    await rejection
    expect(database.close).toHaveBeenCalledOnce()
  })

  it('fecha conexão em exceção síncrona de put e falha de leitura', async () => {
    const failedWrite = databaseDouble('throw')
    await expect(saveSong(songFixture())).rejects.toThrow('Falha síncrona')
    expect(failedWrite.close).toHaveBeenCalledOnce()
    const failedRead = databaseDouble('complete', true)
    await expect(getSong('missing')).rejects.toThrow('Falha de leitura')
    await expect(listSongs()).rejects.toThrow('Falha de leitura')
    expect(failedRead.close).toHaveBeenCalledTimes(2)
  })
})
