import type { TestSession } from '../types/music'
import { openCifraiDatabase, SESSION_STORE_NAME } from './database'

export async function saveSession(session: TestSession): Promise<void> {
  const database = await openCifraiDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(SESSION_STORE_NAME, 'readwrite')
    transaction.objectStore(SESSION_STORE_NAME).put(session)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function listSessions(): Promise<TestSession[]> {
  const database = await openCifraiDatabase()
  const sessions = await new Promise<TestSession[]>((resolve, reject) => {
    const request = database.transaction(SESSION_STORE_NAME, 'readonly').objectStore(SESSION_STORE_NAME).getAll()
    request.onsuccess = () => resolve(request.result as TestSession[])
    request.onerror = () => reject(request.error)
  })
  database.close()
  return sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}
