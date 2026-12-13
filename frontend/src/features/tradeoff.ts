import { db } from '../data/db'
import { liveEntries } from '../data/ledger'
import { SETTINGS_ID } from '../data/repo'
import type { Category, Entry, Jar, Settings } from '../data/types'

/** One lunch, used as the yardstick when no jar is pinned. */
export const LUNCH_CENTAVOS = 7500

/** Saving pace looks back this many days, today included. */
export const PACE_WINDOW_DAYS = 28

export const ALERTS_KEY_PREFIX = 'bums.alerts.'

/** Local calendar date as YYYY-MM-DD. */
export function localDateKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Shift a YYYY-MM-DD date by whole days in local time. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return localDateKey(new Date(year, month - 1, date + days))
}

export interface ShouldAlertInput {
  entry: Entry
  category: Category | undefined
  /** Today's live expenses in want categories; the entry itself is ignored if present. */
  todaysEntries: readonly Entry[]
  settings: Pick<Settings, 'alertThreshold' | 'alertsPerDay'>
  alertsShownToday: number
}

/**
 * True for a want expense that is big on its own, or that makes today's want total cross the
 * threshold, while today's alert cap is not used up.
 */
export function shouldAlert({
  entry,
  category,
  todaysEntries,
  settings,
  alertsShownToday,
}: ShouldAlertInput): boolean {
  if (entry.type !== 'expense' || entry.voided) return false
  if (!category || category.kind !== 'want') return false
  if (alertsShownToday >= settings.alertsPerDay) return false

  const threshold = settings.alertThreshold
  if (entry.amount >= threshold) return true

  const before = todaysEntries
    .filter((other) => other.id !== entry.id && other.type === 'expense')
    .reduce((sum, other) => sum + other.amount, 0)
  // Only the entry that crosses the line alerts, not every small want after it.
  return before < threshold && before + entry.amount >= threshold
}

/** "₱180" for whole pesos, "₱180.50" otherwise. */
export function shortPeso(centavos: number): string {
  const pesos = centavos / 100
  const hasCents = centavos % 100 !== 0
  return `₱${pesos.toLocaleString('en-PH', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  })}`
}

/** The pinned, non-archived jar with the lowest pinOrder. */
export function firstPinnedJar(jars: readonly Jar[]): Jar | undefined {
  return jars
    .filter((jar) => !jar.archived && jar.pinOrder !== null)
    .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0))[0]
}

/** Centavos per day added to a jar over the last 28 days (today included). */
export function jarPacePerDay(jarId: string, entries: readonly Entry[], today: string): number {
  const from = addDays(today, -(PACE_WINDOW_DAYS - 1))
  const added = liveEntries(entries)
    .filter((entry) => entry.type === 'jar_add' && entry.jarId === jarId)
    .filter((entry) => {
      const day = entry.occurredAt.slice(0, 10)
      return day >= from && day <= today
    })
    .reduce((sum, entry) => sum + entry.amount, 0)
  return added / PACE_WINDOW_DAYS
}

export interface TradeoffMessageInput {
  amount: number
  /** Jars to compare against; the first pinned one is used. */
  pinnedJars: readonly Jar[]
  entries: readonly Entry[]
  /** YYYY-MM-DD */
  today: string
  /** What was bought, e.g. "milk tea". */
  label?: string
}

/** "₱180 milk tea = 6% of 💻 Laptop · about 5 days later at your saving pace", or "= N lunches". */
export function tradeoffMessage({
  amount,
  pinnedJars,
  entries,
  today,
  label,
}: TradeoffMessageInput): string {
  const subject = label ? `${shortPeso(amount)} ${label}` : shortPeso(amount)
  const jar = firstPinnedJar(pinnedJars)

  if (jar && jar.target > 0) {
    const percent = Math.round((amount / jar.target) * 100)
    const percentText = percent === 0 && amount > 0 ? '<1%' : `${percent}%`
    let message = `${subject} = ${percentText} of ${jar.emoji} ${jar.name}`
    const pace = jarPacePerDay(jar.id, entries, today)
    if (pace > 0) {
      const days = Math.ceil(amount / pace)
      message += ` · about ${days} ${days === 1 ? 'day' : 'days'} later at your saving pace`
    }
    return message
  }

  const lunches = Math.round((amount / LUNCH_CENTAVOS) * 10) / 10
  return `${subject} = ${lunches} ${lunches === 1 ? 'lunch' : 'lunches'}`
}

function alertsKey(day: string): string {
  return `${ALERTS_KEY_PREFIX}${day}`
}

/** How many trade-off alerts were shown on a day (localStorage `bums.alerts.<day>`). */
export function readAlertsShown(day: string): number {
  try {
    const value = Number.parseInt(window.localStorage.getItem(alertsKey(day)) ?? '0', 10)
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

/** Count one more alert shown on a day. */
export function recordAlertShown(day: string): void {
  try {
    window.localStorage.setItem(alertsKey(day), String(readAlertsShown(day) + 1))
  } catch {
    // Storage can be unavailable (private mode); the cap then simply resets.
  }
}

const DEFAULT_ALERT_SETTINGS = { alertThreshold: 10000, alertsPerDay: 3 }

/**
 * Check a freshly saved expense against the alert rules using current data.
 * Returns the card message and records the alert, or null when no card should show.
 */
export async function evaluateTradeoff(entry: Entry, label?: string): Promise<string | null> {
  if (entry.type !== 'expense' || !entry.categoryId) return null

  const [categories, entries, jars, settings] = await Promise.all([
    db.categories.toArray(),
    db.entries.toArray(),
    db.jars.toArray(),
    db.settings.get(SETTINGS_ID),
  ])
  const category = categories.find((item) => item.id === entry.categoryId)
  const wantIds = new Set(categories.filter((item) => item.kind === 'want').map((item) => item.id))
  const today = entry.occurredAt.slice(0, 10) || localDateKey()
  const todaysEntries = liveEntries(entries).filter(
    (item) =>
      item.type === 'expense' &&
      item.categoryId !== null &&
      wantIds.has(item.categoryId) &&
      item.occurredAt.slice(0, 10) === today,
  )
  const alertDay = localDateKey()

  const alert = shouldAlert({
    entry,
    category,
    todaysEntries,
    settings: settings ?? DEFAULT_ALERT_SETTINGS,
    alertsShownToday: readAlertsShown(alertDay),
  })
  if (!alert) return null

  recordAlertShown(alertDay)
  return tradeoffMessage({
    amount: entry.amount,
    pinnedJars: jars,
    entries,
    today: localDateKey(),
    label: label ?? category?.name.toLowerCase(),
  })
}
