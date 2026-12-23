import type { ReactNode } from 'react'

export type StackCardTone = 'need' | 'want' | 'jar'

export interface StackCardProps {
  tone?: StackCardTone
  icon?: ReactNode
  label?: string
  name: string
  amount?: ReactNode
  centavos?: number
  onClick?: () => void
  className?: string
}

const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const toneClasses: Record<StackCardTone, string> = {
  need: 'bg-tile text-fg',
  want: 'bg-raised text-fg',
  jar: 'bg-block text-block-ink',
}

/** Large rounded card with an icon badge, label, title, and right-aligned amount. */
export function StackCard({
  tone = 'need',
  icon,
  label,
  name,
  amount,
  centavos,
  onClick,
  className = '',
}: StackCardProps) {
  const isJar = tone === 'jar'
  const formattedAmount =
    amount !== undefined
      ? amount
      : centavos !== undefined
        ? phpFormatter.format(Math.round(centavos) / 100)
        : null

  const content = (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        {icon ? (
          <div
            className={`mb-3 flex h-10 w-10 items-center justify-center rounded-full ${
              isJar
                ? 'bg-block-ink/10 text-block-ink'
                : tone === 'want'
                  ? 'bg-fg/10 text-fg'
                  : 'bg-raised text-fg'
            }`}
          >
            {icon}
          </div>
        ) : null}
        {label ? (
          <p
            className={`font-mono text-xs uppercase tracking-[0.08em] ${isJar ? 'text-block-ink/60' : 'text-fg/60'}`}
          >
            {label}
          </p>
        ) : null}
        <p className="truncate text-xl font-medium leading-snug">{name}</p>
      </div>
      {formattedAmount !== null ? (
        <div className="shrink-0 self-end text-right font-mono text-base tabular-nums">
          {formattedAmount}
        </div>
      ) : null}
    </div>
  )

  const sharedClasses = `w-full rounded-[20px] p-4 text-left transition-transform ${toneClasses[tone]} ${className}`

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${sharedClasses} min-h-[44px] cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink`}
      >
        {content}
      </button>
    )
  }

  return <div className={sharedClasses}>{content}</div>
}
