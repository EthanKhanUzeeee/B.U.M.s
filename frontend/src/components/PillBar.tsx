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

const sideClass =
  'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-raised active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

/** Full-pill action bar on a tile surface: two labelled actions flanking a round center button. */
export function PillBar({ leftAction, centerAction, rightAction, className = '' }: PillBarProps) {
  const left = leftAction ?? { label: 'Transfer' }
  const center = centerAction ?? { label: 'Quick actions' }
  const right = rightAction ?? { label: 'Receive' }

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-full bg-tile p-2 text-fg ${className}`}
    >
      <button type="button" onClick={left.onClick} className={sideClass}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-fg">
          {left.icon ?? <ArrowUpRightIcon className="h-4 w-4" />}
        </span>
        <span>{left.label}</span>
      </button>

      <button
        type="button"
        aria-label={center.label}
        onClick={center.onClick}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-fg transition-transform duration-150 ease-out hover:bg-fg/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
      >
        {center.icon ?? <GridIcon className="h-5 w-5" />}
      </button>

      <button type="button" onClick={right.onClick} className={sideClass}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-fg">
          {right.icon ?? <ArrowDownLeftIcon className="h-4 w-4" />}
        </span>
        <span>{right.label}</span>
      </button>
    </div>
  )
}
