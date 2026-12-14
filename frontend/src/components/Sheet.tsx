import { useEffect, type ReactNode } from 'react'
import { CloseIcon } from './Icons'

export interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  headerLeft?: ReactNode
  children: ReactNode
}

/** White sheet with rounded top corners, ink/40 backdrop, and Escape/backdrop dismiss. Centered dialog from `md`. */
export function Sheet({ open, onClose, title = 'Actions', headerLeft, children }: SheetProps) {
  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      data-testid="sheet-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[32px] bg-white px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl md:max-h-[85dvh] md:max-w-[520px] md:rounded-[32px] md:px-7 md:pt-5 md:pb-7"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink/15 md:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between gap-2 md:mb-5">
          <div className="flex min-w-0 items-center gap-2">
            {headerLeft}
            <h2 className="truncate text-lg font-bold tracking-tight text-ink">{title}</h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-mist hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
