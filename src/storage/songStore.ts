import { validateSong } from '../library/validators/songValidator'
import type { ExperimentalSessionMetrics, Song } from '../types/song'
import { EXPERIMENTAL_SESSION_STORE_NAME, openCifraiDatabase, SONG_STORE_NAME } from './database'

async function transact(storeName: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => void): Promise<void> {
  const database = await openCifraiDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, mode)
    action(transaction.objectStore(storeName))
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function saveSong(song: Song): Promise<void> {
  const validated = validateSong(song)
  validated.updatedAt = new Date().toISOString()
  await transact(SONG_STORE_NAME, 'readwrite', (store) => store.put(validated))
}

export async function saveSongs(songs: Song[]): Promise<void> {
  const validated = songs.map(validateSong)
  await transact(SONG_STORE_NAME, 'readwrite', (store) => validated.forEach((song) => store.put(song)))
}

export async function listSongs(): Promise<Song[]> {
  const database = await openCifraiDatabase()
  const values = await new Promise<unknown[]>((resolve, reject) => {
    const request = database.transaction(SONG_STORE_NAME, 'readonly').objectStore(SONG_STORE_NAME).getAll()
    request.onsuccess = () => resolve(request.result as unknown[])
    request.onerror = () => reject(request.error)
  })
  database.close()
  return values.map(validateSong).sort((left, right) => left.title.localeCompare(right.title, 'pt-BR'))
}

export async function getSong(id: string): Promise<Song | null> {
  const database = await openCifraiDatabase()
  const value = await new Promise<unknown>((resolve, reject) => {
    const request = database.transaction(SONG_STORE_NAME, 'readonly').objectStore(SONG_STORE_NAME).get(id)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  database.close()
  return value ? validateSong(value) : null
}

export async function deleteSong(id: string): Promise<void> {
  await transact(SONG_STORE_NAME, 'readwrite', (store) => store.delete(id))
}

export async function saveExperimentalSession(session: ExperimentalSessionMetrics): Promise<void> {
  await transact(EXPERIMENTAL_SESSION_STORE_NAME, 'readwrite', (store) => store.put(session))
}

export async function listExperimentalSessions(): Promise<ExperimentalSessionMetrics[]> {
  const database = await openCifraiDatabase()
  const values = await new Promise<ExperimentalSessionMetrics[]>((resolve, reject) => {
    const request = database.transaction(EXPERIMENTAL_SESSION_STORE_NAME, 'readonly')
      .objectStore(EXPERIMENTAL_SESSION_STORE_NAME)
      .getAll()
    request.onsuccess = () => resolve(request.result as ExperimentalSessionMetrics[])
    request.onerror = () => reject(request.error)
  })
  database.close()
  return values.sort((left, right) => right.startedAt.localeCompare(left.startedAt))
}
