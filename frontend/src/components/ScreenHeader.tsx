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
          <p className="mb-1 text-[15px] font-medium leading-snug text-ink/50">{label}</p>
        ) : null}
        <h1 className="text-[48px] font-bold leading-none tracking-tight text-ink sm:text-[56px]">
          {title}
        </h1>
      </div>
      {rightSlot ? <div className="shrink-0 pt-1">{rightSlot}</div> : null}
    </header>
  )
}
