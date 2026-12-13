import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db } from '../data/db'
import { editEntry } from '../data/repo'
import type { EntryVerdict } from '../data/types'

export interface TradeoffAlert {
  entryId: string
  message: string
}

export interface TradeoffCardProps {
  alert: TradeoffAlert | null
  onDismiss: () => void
  durationMs?: number
}

/**
 * Compact blush card shown just above the UndoBar after a "want" expense.
 * Answering appends the verdict as an edit; it hides itself after ~8 s otherwise.
 */
export function TradeoffCard({ alert, onDismiss, durationMs = 8000 }: TradeoffCardProps) {
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!alert) return
    const timer = window.setTimeout(onDismiss, durationMs)
    return () => window.clearTimeout(timer)
  }, [alert, durationMs, onDismiss])

  // An undo or edit of the entry (from the UndoBar) makes the question stale.
  useEffect(() => {
    if (!alert) return
    const subscription = liveQuery(() =>
      db.entries.where('supersedes').equals(alert.entryId).count(),
    ).subscribe({
      next: (count) => {
        if (count > 0) onDismiss()
      },
    })
    return () => subscription.unsubscribe()
  }, [alert, onDismiss])

  if (!alert) return null

  async function answer(verdict: EntryVerdict) {
    if (!alert || saving) return
    setSaving(true)
    try {
      await editEntry(alert.entryId, { verdict })
    } catch {
      // The entry may have been undone meanwhile; there is nothing left to tag.
    } finally {
      setSaving(false)
      onDismiss()
    }
  }

  const buttonClass =
    'min-h-[44px] flex-1 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60'

  return (
    <div
      role="alert"
      aria-label="Trade-off"
      className="fixed bottom-[calc(10rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[448px] -translate-x-1/2 rounded-2xl border border-pink/20 bg-blush p-4 text-ink shadow-xl"
    >
      <p className="text-sm font-medium leading-snug text-ink">{alert.message}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void answer('worth')}
          className={`${buttonClass} bg-ink text-white hover:bg-ink/85`}
        >
          Worth it
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void answer('regret')}
          className={`${buttonClass} bg-white text-ink ring-1 ring-ink/10 hover:bg-mist`}
        >
          Regret
        </button>
      </div>
    </div>
  )
}
