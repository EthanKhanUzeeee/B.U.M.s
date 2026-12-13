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
  need: 'bg-mist even:bg-white border border-ink/6 text-ink',
  want: 'bg-blush even:bg-pink/15 border border-ink/5 text-ink',
  jar: 'bg-plum text-white border border-white/10',
}

/** Large rounded card with a badge, label, title, and right-aligned amount. */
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
            className={`mb-3 flex h-10 w-10 items-center justify-center rounded-full text-lg ${
              isJar ? 'bg-white/15 text-white' : 'bg-white text-ink shadow-xs ring-1 ring-ink/8'
            }`}
          >
            {icon}
          </div>
        ) : null}
        {label ? (
          <p className={`text-xs font-medium ${isJar ? 'text-white/75' : 'text-ink/55'}`}>
            {label}
          </p>
        ) : null}
        <p className="truncate text-[22px] font-semibold leading-snug tracking-tight">{name}</p>
      </div>
      {formattedAmount !== null ? (
        <div className="shrink-0 self-end text-right text-xl font-semibold tracking-tight tabular-nums">
          {formattedAmount}
        </div>
      ) : null}
    </div>
  )

  const sharedClasses = `w-full rounded-[28px] p-5 text-left transition-transform ${toneClasses[tone]} ${className}`

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${sharedClasses} min-h-[44px] cursor-pointer active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
      >
        {content}
      </button>
    )
  }

  return <div className={sharedClasses}>{content}</div>
}
