import { restoreMelodyReference } from '../melody/melodyRepresentation'
import type { MelodyReference } from '../types/melodyMatching'
import { MELODY_REFERENCE_STORE_NAME, openCifraiDatabase } from './database'

export async function saveMelodyReference(reference: MelodyReference): Promise<void> {
  const database = await openCifraiDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MELODY_REFERENCE_STORE_NAME, 'readwrite')
    transaction.objectStore(MELODY_REFERENCE_STORE_NAME).put(reference)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function saveMelodyReferences(references: MelodyReference[]): Promise<void> {
  const database = await openCifraiDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MELODY_REFERENCE_STORE_NAME, 'readwrite')
    const store = transaction.objectStore(MELODY_REFERENCE_STORE_NAME)
    references.forEach((reference) => store.put(reference))
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function listMelodyReferences(): Promise<MelodyReference[]> {
  const database = await openCifraiDatabase()
  const stored = await new Promise<unknown[]>((resolve, reject) => {
    const request = database.transaction(MELODY_REFERENCE_STORE_NAME, 'readonly')
      .objectStore(MELODY_REFERENCE_STORE_NAME)
      .getAll()
    request.onsuccess = () => resolve(request.result as unknown[])
    request.onerror = () => reject(request.error)
  })
  database.close()
  return stored.map(restoreMelodyReference).sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}

export async function deleteMelodyReference(id: string): Promise<void> {
  const database = await openCifraiDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MELODY_REFERENCE_STORE_NAME, 'readwrite')
    transaction.objectStore(MELODY_REFERENCE_STORE_NAME).delete(id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

