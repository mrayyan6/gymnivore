import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { shrinkPhoto } from '@/ai/photo'
import { DEMO } from '@/lib/account'

/** A temporary address for showing a photo, released when the photo changes or the screen closes. */
export function useObjectUrl(photo: Blob | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!photo) return setUrl(null)
    const made = URL.createObjectURL(photo)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [photo])
  return url
}

export type Shot = Awaited<ReturnType<typeof shrinkPhoto>>
/** Holds one picked photo, already made small. Only the newest pick counts. */
export function usePhoto() {
  const [shot, setShot] = useState<Shot | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const latest = useRef(0)
  useEffect(() => () => { latest.current++ }, [])
  const clear = useCallback(() => { latest.current++; setShot(null); setError(''); setBusy(false) }, [])
  const pick = useCallback(async (file: File) => {
    clear(); setBusy(true)
    const mine = latest.current
    const result = await shrinkPhoto(file).catch((e: unknown) => (e instanceof Error ? e.message : 'That photo could not be prepared.'))
    if (mine !== latest.current) return
    setBusy(false)
    if (typeof result === 'string') setError(result); else setShot(result)
  }, [clear])
  return { shot, error, busy, pick, clear }
}

const watch = (tell: () => void) => {
  window.addEventListener('online', tell); window.addEventListener('offline', tell)
  return () => { window.removeEventListener('online', tell); window.removeEventListener('offline', tell) }
}
/** Why a photo cannot be kept right now, or null when it can. */
export function useNoStorage(): string | null {
  const online = useSyncExternalStore(watch, () => navigator.onLine)
  return DEMO ? 'The demo does not keep photos' : online ? null : 'You are offline'
}
