import { liveQuery } from 'dexie'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { countPending, getSyncStatus, subscribeSync, type SyncStatus } from './sync-engine'

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeSync, getSyncStatus, getSyncStatus)
}

/** Live number of local rows waiting to be written to the sheet. */
export function usePendingCount(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const subscription = liveQuery(countPending).subscribe({
      next: setCount,
      error: () => {},
    })
    return () => subscription.unsubscribe()
  }, [])
  return count
}

export function pendingLabel(count: number): string {
  return `${count} waiting to sync`
}

/** Dot colour and accessible label for the AppLayout sync indicator. */
export function syncDotState(
  online: boolean,
  pending: number,
  needsSignIn = false,
): { label: string; dotClass: string } {
  if (!online) return { label: 'Offline', dotClass: 'bg-mist ring-1 ring-ink/25' }
  if (needsSignIn) return { label: 'Sign in to sync', dotClass: 'bg-warn' }
  if (pending > 0) return { label: pendingLabel(pending), dotClass: 'bg-pink' }
  return { label: 'Synced', dotClass: 'bg-ink' }
}
