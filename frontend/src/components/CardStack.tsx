import type { ReactNode } from 'react'

export interface CardStackProps {
  children: ReactNode
  className?: string
}

/** Overlaps stacked cards vertically by ~24px while keeping their content clear. */
export function CardStack({ children, className = '' }: CardStackProps) {
  return (
    <div className={`flex flex-col [&>*:not(:last-child)]:pb-10 [&>*+*]:-mt-6 ${className}`}>
      {children}
    </div>
  )
}
