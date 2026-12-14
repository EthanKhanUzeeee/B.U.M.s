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
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-[448px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-2 text-fg"
    >
      <p className="min-w-0 truncate font-mono text-xs tracking-[0.08em] text-fg uppercase">
        {message}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[44px] rounded-xl px-3 text-sm font-medium text-fg/60 transition-[color,background-color,transform] duration-150 ease-out hover:bg-tile hover:text-fg active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          >
            Edit
          </button>
        ) : null}
        <button
          type="button"
          onClick={onUndo}
          className="min-h-[44px] rounded-xl bg-tile px-3 text-sm font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-canvas active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Undo
        </button>
      </div>
    </div>
  )
}
