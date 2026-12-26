import { useEffect, useRef } from 'react'
import { useAccount } from '@/lib/account'
import { startKeeper, type Keeper } from './keeper'

/** Keeps the widget summary up to date while the app is open. Use it once, inside the signed in part of the app. */
export function useWidgetSnapshot(ready: boolean) {
  const { userId, sync } = useAccount()
  const keeper = useRef<Keeper | null>(null)
  const maySave = useRef(false)
  useEffect(() => {
    // While offline or in the middle of a sync, this device may hold old or half of the data.
    maySave.current = sync === 'synced' || sync === 'waiting'
    keeper.current?.check()
  }, [sync])
  useEffect(() => {
    if (!userId || !ready) return
    const mine = startKeeper(() => maySave.current)
    const wake = () => { if (document.visibilityState === 'visible') mine.check() }
    keeper.current = mine
    document.addEventListener('visibilitychange', wake)
    return () => { document.removeEventListener('visibilitychange', wake); mine.stop(); keeper.current = null }
  }, [userId, ready])
}
