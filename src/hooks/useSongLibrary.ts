import { useCallback, useEffect, useState } from 'react'
import { listSongs } from '../storage/songStore'
import type { Song } from '../types/song'

export function useSongLibrary() {
  const [songs, setSongs] = useState<Song[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setSongs(await listSongs())
      setError(null)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir o banco musical local.')
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void listSongs().then(
      (stored) => {
        if (!active) return
        setSongs(stored)
        setError(null)
        setLoading(false)
      },
      (reason: unknown) => {
        if (!active) return
        setError(reason instanceof Error ? reason.message : 'Não foi possível abrir o banco musical local.')
        setLoading(false)
      },
    )
    return () => { active = false }
  }, [])
  return { songs, loading, error, refresh }
}
