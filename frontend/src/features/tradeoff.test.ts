import { beforeEach, describe, expect, test } from 'vitest'
import type { Category, Entry, Jar } from '../data/types'
import {
  addDays,
  readAlertsShown,
  recordAlertShown,
  shouldAlert,
  tradeoffMessage,
} from './tradeoff'

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: crypto.randomUUID(),
    type: 'expense',
    amount: 5000,
    delta: null,
    accountId: 'acc',
    toAccountId: null,
    fee: 0,
    categoryId: 'cat-want',
    jarId: null,
    presetId: null,
    note: '',
    verdict: null,
    occurredAt: '2026-12-13T12:00:00+08:00',
    supersedes: null,
    voided: false,
    updatedAt: '2026-12-13T12:00:00+08:00',
    synced: 0,
    ...overrides,
  }
}

const want: Category = {
  id: 'cat-want',
  name: 'Milk tea',
  emoji: '🧋',
  kind: 'want',
  archived: false,
  updatedAt: '',
  synced: 0,
}
const need: Category = { ...want, id: 'cat-need', name: 'Lunch', kind: 'need' }
const settings = { alertThreshold: 10000, alertsPerDay: 3 }

function jar(overrides: Partial<Jar> = {}): Jar {
  return {
    id: 'jar-laptop',
    name: 'Laptop',
    emoji: '💻',
    target: 300000,
    deadline: null,
    pinOrder: 1,
    archived: false,
    updatedAt: '',
    synced: 0,
    ...overrides,
  }
}

describe('shouldAlert', () => {
  test('alerts a want expense at or above the threshold', () => {
    const big = entry({ amount: 10000 })
    expect(
      shouldAlert({ entry: big, category: want, todaysEntries: [], settings, alertsShownToday: 0 }),
    ).toBe(true)
    const small = entry({ amount: 9999 })
    expect(
      shouldAlert({
        entry: small,
        category: want,
        todaysEntries: [],
        settings,
        alertsShownToday: 0,
      }),
    ).toBe(false)
  })

  test('never alerts needs or non-expenses', () => {
    const big = entry({ amount: 50000, categoryId: 'cat-need' })
    expect(
      shouldAlert({ entry: big, category: need, todaysEntries: [], settings, alertsShownToday: 0 }),
    ).toBe(false)
    const income = entry({ type: 'income', amount: 50000 })
    expect(
      shouldAlert({
        entry: income,
        category: want,
        todaysEntries: [],
        settings,
        alertsShownToday: 0,
      }),
    ).toBe(false)
  })

  test('alerts only the entry that crosses the daily want total', () => {
    const first = entry({ amount: 6000 })
    const crossing = entry({ amount: 5000 })
    expect(
      shouldAlert({
        entry: crossing,
        category: want,
        todaysEntries: [first, crossing],
        settings,
        alertsShownToday: 0,
      }),
    ).toBe(true)

    const after = entry({ amount: 2000 })
    expect(
      shouldAlert({
        entry: after,
        category: want,
        todaysEntries: [first, crossing, after],
        settings,
        alertsShownToday: 1,
      }),
    ).toBe(false)
  })

  test('respects the daily cap', () => {
    const big = entry({ amount: 20000 })
    expect(
      shouldAlert({ entry: big, category: want, todaysEntries: [], settings, alertsShownToday: 3 }),
    ).toBe(false)
    expect(
      shouldAlert({ entry: big, category: want, todaysEntries: [], settings, alertsShownToday: 2 }),
    ).toBe(true)
  })
})

describe('tradeoffMessage', () => {
  const today = '2026-12-13'

  test('shows percent of the first pinned jar', () => {
    const message = tradeoffMessage({
      amount: 18000,
      pinnedJars: [jar({ id: 'other', name: 'Trip', pinOrder: 2 }), jar()],
      entries: [],
      today,
      label: 'milk tea',
    })
    expect(message).toBe('₱180 milk tea = 6% of 💻 Laptop')
  })

  test('adds days later from the last 28 days of jar adds', () => {
    const adds = [
      // 28 days back counts only from today - 27.
      entry({
        type: 'jar_add',
        jarId: 'jar-laptop',
        amount: 14000,
        occurredAt: `${today}T09:00:00+08:00`,
      }),
      entry({
        type: 'jar_add',
        jarId: 'jar-laptop',
        amount: 14000,
        occurredAt: `${addDays(today, -27)}T09:00:00+08:00`,
      }),
      entry({
        type: 'jar_add',
        jarId: 'jar-laptop',
        amount: 99999,
        occurredAt: `${addDays(today, -28)}T09:00:00+08:00`,
      }),
    ]
    // pace = 28000 / 28 = 1000 per day; 18000 / 1000 = 18 days.
    const message = tradeoffMessage({
      amount: 18000,
      pinnedJars: [jar()],
      entries: adds,
      today,
      label: 'milk tea',
    })
    expect(message).toBe(
      '₱180 milk tea = 6% of 💻 Laptop · about 18 days later at your saving pace',
    )

    // Rounds days up.
    expect(tradeoffMessage({ amount: 18050, pinnedJars: [jar()], entries: adds, today })).toContain(
      'about 19 days later',
    )
  })

  test('falls back to lunches without a pinned jar', () => {
    expect(
      tradeoffMessage({
        amount: 18000,
        pinnedJars: [jar({ pinOrder: null })],
        entries: [],
        today,
        label: 'milk tea',
      }),
    ).toBe('₱180 milk tea = 2.4 lunches')
    expect(tradeoffMessage({ amount: 7500, pinnedJars: [], entries: [], today })).toBe(
      '₱75 = 1 lunch',
    )
  })
})

describe('alert counter', () => {
  beforeEach(() => window.localStorage.clear())

  test('counts alerts per day in bums.alerts.<day>', () => {
    expect(readAlertsShown('2026-12-13')).toBe(0)
    recordAlertShown('2026-12-13')
    recordAlertShown('2026-12-13')
    expect(window.localStorage.getItem('bums.alerts.2026-12-13')).toBe('2')
    expect(readAlertsShown('2026-12-14')).toBe(0)
  })
})
