/** Text color for a signed amount: green for money added, red for money taken out, else the usual text. */
export function amountTone(amount: string): string {
  if (amount.startsWith('+')) return 'text-ok'
  // Screens use both the hyphen and the true minus sign.
  if (/^[-−]/.test(amount)) return 'text-bad'
  return 'text-fg'
}
