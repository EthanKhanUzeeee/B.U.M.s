export type BigAmountSize = 'sm' | 'md' | 'lg' | 'xl'

export interface BigAmountProps {
  centavos: number
  size?: BigAmountSize
  className?: string
}

const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const sizeClasses: Record<BigAmountSize, string> = {
  sm: 'text-2xl',
  md: 'text-3xl',
  lg: 'text-[44px]',
  xl: 'text-[52px]',
}

/** Formats centavos in en-PH pesos with whole pesos in ink and cents lighter in pink. */
export function BigAmount({ centavos, size = 'lg', className = '' }: BigAmountProps) {
  const pesos = Math.round(centavos) / 100
  const parts = phpFormatter.formatToParts(pesos)
  const decimalIndex = parts.findIndex((part) => part.type === 'decimal')

  const wholePart = (decimalIndex === -1 ? parts : parts.slice(0, decimalIndex))
    .map((part) => part.value)
    .join('')
  const fractionPart =
    decimalIndex === -1
      ? ''
      : parts
          .slice(decimalIndex)
          .map((part) => part.value)
          .join('')

  return (
    <span
      className={`inline-flex items-baseline font-semibold leading-none tracking-tight tabular-nums ${sizeClasses[size]} ${className}`}
    >
      <span className="text-ink">{wholePart}</span>
      {fractionPart ? <span className="font-medium text-pink">{fractionPart}</span> : null}
    </span>
  )
}
