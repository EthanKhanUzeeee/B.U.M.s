import { toCentavos } from '../../data/money'
import { toLocalIso } from '../../data/repo'
import type { Entry } from '../../data/types'

export type AddFormType = 'expense' | 'transfer' | 'income' | 'jar' | 'adjustment'

export type JarMode = 'add' | 'withdraw'

export interface ParsedAddParam {
  form: AddFormType
  jarMode?: JarMode
}

export interface ParsedAmount {
  centavos: number | null
  error: string | null
}

/** Map `?add=<type>` query values to an AddSheet form type. */
export function parseAddQueryParam(value: string | null): ParsedAddParam | null {
  if (!value) return null
  const normalized = value.trim().toLowerCase()

  switch (normalized) {
    case 'expense':
      return { form: 'expense' }
    case 'transfer':
      return { form: 'transfer' }
    case 'income':
      return { form: 'income' }
    case 'jar':
    case 'jar-entry':
    case 'jar_entry':
    case 'jar_add':
      return { form: 'jar', jarMode: 'add' }
    case 'jar_withdraw':
    case 'jar-withdraw':
      return { form: 'jar', jarMode: 'withdraw' }
    case 'adjustment':
      return { form: 'adjustment' }
    default:
      return null
  }
}

/** Validate peso input via `toCentavos`, returning integer centavos or an inline error. */
export function parsePesoInput(
  raw: string,
  options: { allowZero?: boolean; required?: boolean } = {},
): ParsedAmount {
  const { allowZero = false, required = true } = options
  const trimmed = raw.trim()

  if (trimmed.length === 0) {
    return {
      centavos: null,
      error: required ? 'Amount is required' : null,
    }
  }

  let centavos: number
  try {
    centavos = toCentavos(trimmed)
  } catch {
    return {
      centavos: null,
      error: 'Enter a valid peso amount',
    }
  }

  if (!allowZero && centavos <= 0) {
    return {
      centavos: null,
      error: 'Amount must be greater than ₱0.00',
    }
  }

  return { centavos, error: null }
}

/** Format an ISO timestamp or Date as `YYYY-MM-DDTHH:mm` for datetime-local inputs. */
export function toDateTimeLocalValue(source: string | Date = new Date()): string {
  const date = typeof source === 'string' ? new Date(source) : source
  if (Number.isNaN(date.getTime())) {
    return toDateTimeLocalValue(new Date())
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Convert a `YYYY-MM-DDTHH:mm` datetime-local input value into a local ISO 8601 string. */
export function fromDateTimeLocalValue(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) {
    return toLocalIso(new Date())
  }
  const [, y, m, d, hh, mm] = match
  const localDate = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0)
  return toLocalIso(localDate)
}

/** Format integer centavos into an editable decimal string (without ₱ or commas). */
export function centavosToInputString(centavos: number): string {
  const rounded = Math.round(centavos)
  const pesos = (rounded / 100).toFixed(2)
  return pesos.endsWith('.00') ? pesos.slice(0, -3) : pesos
}

/** Format local `YYYY-MM-DD` from a Date or ISO timestamp. */
export function toLocalDateKey(source: string | Date): string {
  if (typeof source === 'string' && /^\d{4}-\d{2}-\d{2}/.test(source)) {
    return source.slice(0, 10)
  }
  const date = typeof source === 'string' ? new Date(source) : source
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Compute today's and yesterday's local `YYYY-MM-DD` keys and format a day group label. */
export function formatDayHeading(dateKey: string, now: Date = new Date()): string {
  const todayKey = toLocalDateKey(now)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const yesterdayKey = toLocalDateKey(yesterday)

  if (dateKey === todayKey) return 'Today'
  if (dateKey === yesterdayKey) return 'Yesterday'

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) return dateKey
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

const FORM_TITLES: Record<AddFormType, string> = {
  expense: 'Expense',
  transfer: 'Transfer',
  income: 'Income',
  jar: 'Jar entry',
  adjustment: 'Adjustment',
}

/** Sheet title for an entry form type. */
export function formTitle(form: AddFormType): string {
  return FORM_TITLES[form]
}

/** Map a stored entry type back to the form that edits it. */
export function formForEntry(entry: Entry): ParsedAddParam {
  switch (entry.type) {
    case 'expense':
      return { form: 'expense' }
    case 'transfer':
      return { form: 'transfer' }
    case 'income':
      return { form: 'income' }
    case 'jar_add':
      return { form: 'jar', jarMode: 'add' }
    case 'jar_withdraw':
      return { form: 'jar', jarMode: 'withdraw' }
    case 'adjustment':
      return { form: 'adjustment' }
  }
}
