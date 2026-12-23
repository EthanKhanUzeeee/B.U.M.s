// Screens use both the hyphen and the true minus sign.
const isMinus = (amount: string) => /^[-−]/.test(amount)

/** Text color for a signed amount: green for money added, red for money taken out, else the usual text. */
export function amountTone(amount: string): string {
  if (amount.startsWith('+')) return 'text-ok'
  if (isMinus(amount)) return 'text-bad-bright'
  return 'text-fg'
}

/**
 * Row highlight matching `amountTone`; empty for unsigned amounts.
 * A flat gradient, so it sits on top of the row's own background and overlapped cards stay solid.
 */
export function amountHighlight(amount: string): string {
  if (amount.startsWith('+')) return 'bg-linear-to-r from-ok/15 to-ok/15'
  if (isMinus(amount)) return 'bg-linear-to-r from-bad/15 to-bad/15'
  return ''
}
