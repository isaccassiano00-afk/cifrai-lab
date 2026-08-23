export const CIFRAI_DATABASE_NAME = 'cifrai-lab'
export const CIFRAI_DATABASE_VERSION = 3
export const SESSION_STORE_NAME = 'test-sessions'
export const MELODY_REFERENCE_STORE_NAME = 'melody-references'
export const SONG_STORE_NAME = 'songs'
export const EXPERIMENTAL_SESSION_STORE_NAME = 'experimental-sessions'

export function openCifraiDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CIFRAI_DATABASE_NAME, CIFRAI_DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(SESSION_STORE_NAME)) {
        database.createObjectStore(SESSION_STORE_NAME, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(MELODY_REFERENCE_STORE_NAME)) {
        database.createObjectStore(MELODY_REFERENCE_STORE_NAME, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(SONG_STORE_NAME)) {
        database.createObjectStore(SONG_STORE_NAME, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(EXPERIMENTAL_SESSION_STORE_NAME)) {
        database.createObjectStore(EXPERIMENTAL_SESSION_STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('O IndexedDB está bloqueado por outra aba. Feche a outra aba e tente novamente.'))
  })
}
