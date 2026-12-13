import { useEffect } from 'react'

export interface UndoBarProps {
  open: boolean
  message: string
  onUndo: () => void
  onEdit?: () => void
  onDismiss: () => void
  durationMs?: number
}

/** Floating dark toast above the bottom navigation that auto-hides after 5 seconds. */
export function UndoBar({
  open,
  message,
  onUndo,
  onEdit,
  onDismiss,
  durationMs = 5000,
}: UndoBarProps) {
  useEffect(() => {
    if (!open) return

    const timer = window.setTimeout(onDismiss, durationMs)
    return () => window.clearTimeout(timer)
  }, [open, message, durationMs, onDismiss])

  if (!open) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-[448px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-2 text-white shadow-xl"
    >
      <p className="min-w-0 truncate text-sm font-medium text-white">{message}</p>
      <div className="flex shrink-0 items-center gap-1">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Edit
          </button>
        ) : null}
        <button
          type="button"
          onClick={onUndo}
          className="min-h-[44px] rounded-xl bg-white/15 px-3 text-sm font-semibold text-white transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Undo
        </button>
      </div>
    </div>
  )
}
