import type { ReactNode } from 'react'
import { ArrowDownLeftIcon, ArrowUpRightIcon, GridIcon } from './Icons'

export interface PillBarAction {
  label: string
  icon?: ReactNode
  onClick?: () => void
}

export interface PillBarProps {
  leftAction?: PillBarAction
  centerAction?: PillBarAction
  rightAction?: PillBarAction
  className?: string
}

/** Black pill action bar with white actions flanking a round center icon button. */
export function PillBar({ leftAction, centerAction, rightAction, className = '' }: PillBarProps) {
  const left = leftAction ?? { label: 'Transfer' }
  const center = centerAction ?? { label: 'Quick actions' }
  const right = rightAction ?? { label: 'Receive' }

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-full bg-ink p-1.5 text-white shadow-lg ${className}`}
    >
      <button
        type="button"
        onClick={left.onClick}
        className="flex min-h-[44px] flex-1 items-center justify-center gap-2.5 rounded-full px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-ink">
          {left.icon ?? <ArrowUpRightIcon className="h-4 w-4" />}
        </span>
        <span>{left.label}</span>
      </button>

      <button
        type="button"
        aria-label={center.label}
        onClick={center.onClick}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {center.icon ?? <GridIcon className="h-5 w-5" />}
      </button>

      <button
        type="button"
        onClick={right.onClick}
        className="flex min-h-[44px] flex-1 items-center justify-center gap-2.5 rounded-full px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-ink">
          {right.icon ?? <ArrowDownLeftIcon className="h-4 w-4" />}
        </span>
        <span>{right.label}</span>
      </button>
    </div>
  )
}
