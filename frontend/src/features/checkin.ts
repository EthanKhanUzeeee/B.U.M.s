import { liveEntries, spendingBetween } from '../data/ledger'
import { formatPeso } from '../data/money'
import type { Account, Category, Entry, Jar, Settings } from '../data/types'

/** Accounts not checked within this many days are offered for a balance check. */
const STALE_CHECK_DAYS = 3
/** Keeps the check-in near 60 seconds. */
const MAX_ACCOUNTS_PER_CHECKIN = 2
const DAY_MS = 24 * 60 * 60 * 1000

/** Local calendar date as YYYY-MM-DD. */
export function localDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The calendar day before a YYYY-MM-DD date. */
export function previousDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  // Noon avoids daylight-saving edges turning one step into two days.
  return localDate(new Date(year, month - 1, date - 1, 12))
}

function minutesOfDay(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/** True once the check-in time has passed today and today's check-in is not done or skipped. */
export function isCheckinDue(now: Date, settings: Settings | null | undefined): boolean {
  if (!settings) return false
  if (settings.lastCheckinDate === localDate(now)) return false
  const target = minutesOfDay(settings.checkinTime)
  if (target === null) return false
  return now.getHours() * 60 + now.getMinutes() >= target
}

/** Non-archived accounts never checked or checked over 3 days ago, oldest first, at most 2. */
export function accountsToCheck(accounts: readonly Account[], now: Date): Account[] {
  const cutoff = now.getTime() - STALE_CHECK_DAYS * DAY_MS
  const checkedAt = (account: Account) =>
    account.lastCheckedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(account.lastCheckedAt)

  return accounts
    .filter((account) => !account.archived && checkedAt(account) < cutoff)
    .sort((a, b) => checkedAt(a) - checkedAt(b))
    .slice(0, MAX_ACCOUNTS_PER_CHECKIN)
}

/** Streak after checking in on `today`: +1 if the last check-in was yesterday, else 1. */
export function nextStreak(settings: Settings, today: string): number {
  // A second finish on the same day must not grow the streak.
  if (settings.lastCheckinDate === today) return Math.max(1, settings.streak)
  if (settings.lastCheckinDate === previousDay(today)) return settings.streak + 1
  return 1
}

/** Peso amount without ".00" for whole pesos, for short sentences. */
function shortPeso(centavos: number): string {
  const full = formatPeso(centavos)
  return full.endsWith('.00') ? full.slice(0, -3) : full
}

export interface DayRecap {
  total: number
  biggestCategory: { category: Category; amount: number } | null
  line: string
}

/** Today's spending total, biggest expense category and a wants-vs-first-pinned-jar line. */
export function dayRecap(
  entries: readonly Entry[],
  categories: readonly Category[],
  jars: readonly Jar[],
  today: string,
): DayRecap {
  const total = spendingBetween(entries, today, today)
  const categoryById = new Map(categories.map((category) => [category.id, category]))

  const byCategory = new Map<string, number>()
  let wants = 0
  for (const entry of liveEntries(entries)) {
    if (entry.type !== 'expense' || entry.occurredAt.slice(0, 10) !== today) continue
    if (entry.categoryId) {
      byCategory.set(entry.categoryId, (byCategory.get(entry.categoryId) ?? 0) + entry.amount)
      if (categoryById.get(entry.categoryId)?.kind === 'want') wants += entry.amount
    }
  }

  let biggestCategory: DayRecap['biggestCategory'] = null
  for (const [categoryId, amount] of byCategory) {
    const category = categoryById.get(categoryId)
    if (category && (biggestCategory === null || amount > biggestCategory.amount)) {
      biggestCategory = { category, amount }
    }
  }

  const firstPinned = jars
    .filter((jar) => !jar.archived && jar.pinOrder !== null)
    .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0))[0]

  let line = ''
  if (firstPinned && firstPinned.target > 0 && wants > 0) {
    const percent = Math.round((wants / firstPinned.target) * 100)
    const percentText = percent < 1 ? '<1%' : `${percent}%`
    line = `Today's wants ${shortPeso(wants)} = ${percentText} of ${firstPinned.emoji} ${firstPinned.name}`
  }

  return { total, biggestCategory, line }
}
