import type { ReactNode } from 'react'

export interface ScreenHeaderProps {
  label?: string
  title: string
  rightSlot?: ReactNode
}

/** Displays a muted category label above a large, tight-tracked screen heading. */
export function ScreenHeader({ label, title, rightSlot }: ScreenHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div>
        {label ? (
          <p className="mb-2 font-mono text-xs font-normal uppercase leading-snug tracking-[0.08em] text-fg/60">
            {label}
          </p>
        ) : null}
        <h1 className="text-[56px] font-bold leading-none tracking-[-0.03em] text-fg lg:text-[72px]">
          {title}
        </h1>
      </div>
      {rightSlot ? <div className="shrink-0 pt-1">{rightSlot}</div> : null}
    </header>
  )
}
