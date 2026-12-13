import { toCentavos } from '../data/money'
import type { AccountKind } from '../data/types'

export const ACCOUNT_KIND_OPTIONS: ReadonlyArray<{
  value: AccountKind
  label: string
  defaultEmoji: string
}> = [
  { value: 'cash', label: 'Cash', defaultEmoji: '💵' },
  { value: 'bank', label: 'Bank', defaultEmoji: '🏦' },
  { value: 'ewallet', label: 'E-wallet', defaultEmoji: '📱' },
]

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Cash',
  bank: 'Bank',
  ewallet: 'E-wallet',
}

export const ACCOUNT_EMOJI_CHOICES = ['💵', '🏦', '📱', '💳', '🪙', '👛'] as const

/** Format an account's lastCheckedAt timestamp into a human-readable "checked X days ago" label. */
export function formatLastChecked(lastCheckedAt: string | null): string {
  if (!lastCheckedAt) {
    return 'never checked'
  }
  const checkedMs = Date.parse(lastCheckedAt)
  if (Number.isNaN(checkedMs)) {
    return 'never checked'
  }
  const days = Math.max(0, Math.floor((Date.now() - checkedMs) / 86_400_000))
  if (days === 0) {
    return 'checked today'
  }
  if (days === 1) {
    return 'checked 1 day ago'
  }
  return `checked ${days} days ago`
}

/** Parse a user-entered peso amount with toCentavos, returning a safe result or inline error. */
export function parsePesoInput(
  raw: string,
): { ok: true; centavos: number } | { ok: false; error: string } {
  try {
    return { ok: true, centavos: toCentavos(raw) }
  } catch {
    return { ok: false, error: 'Enter a valid non-negative peso amount.' }
  }
}
