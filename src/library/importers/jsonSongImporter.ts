import type { Song } from '../../types/song'
import { validateSong } from '../validators/songValidator'

export function importSongsFromJson(text: string): Song[] {
  const parsed = JSON.parse(text) as unknown
  const values = Array.isArray(parsed) ? parsed : [parsed]
  if (!values.length) throw new Error('O JSON não contém músicas.')
  return values.map(validateSong)
}
