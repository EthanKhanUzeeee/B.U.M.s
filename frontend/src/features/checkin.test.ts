import { describe, expect, test } from 'vitest'
import type { Account, Category, Entry, Jar, Settings } from '../data/types'
import { buildDailyReminderIcs } from './ics'
import {
  accountsToCheck,
  dayRecap,
  isCheckinDue,
  localDate,
  nextStreak,
  previousDay,
} from './checkin'

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    id: 'settings',
    checkinTime: '20:00',
    alertThreshold: 10000,
    alertsPerDay: 3,
    lastCheckinDate: null,
    streak: 0,
    setupDone: true,
    updatedAt: '2026-12-13T08:00:00+08:00',
    synced: 0,
    ...overrides,
  }
}

function account(id: string, lastCheckedAt: string | null, archived = false): Account {
  return {
    id,
    name: id,
    kind: 'cash',
    emoji: '💵',
    openingBalance: 0,
    lastCheckedAt,
    archived,
    updatedAt: '',
    synced: 0,
  }
}

function expense(id: string, amount: number, categoryId: string, occurredAt: string): Entry {
  return {
    id,
    type: 'expense',
    amount,
    delta: null,
    accountId: 'acc',
    toAccountId: null,
    fee: 0,
    categoryId,
    jarId: null,
    presetId: null,
    note: '',
    verdict: null,
    occurredAt,
    supersedes: null,
    voided: false,
    updatedAt: occurredAt,
    synced: 0,
  }
}

const categories: Category[] = [
  {
    id: 'lunch',
    name: 'Lunch',
    emoji: '🍱',
    kind: 'need',
    archived: false,
    updatedAt: '',
    synced: 0,
  },
  {
    id: 'milktea',
    name: 'Milk tea',
    emoji: '🧋',
    kind: 'want',
    archived: false,
    updatedAt: '',
    synced: 0,
  },
]

function jar(id: string, pinOrder: Jar['pinOrder'], target: number): Jar {
  return {
    id,
    name: id,
    emoji: '💻',
    target,
    deadline: null,
    pinOrder,
    archived: false,
    updatedAt: '',
    synced: 0,
  }
}

describe('isCheckinDue', () => {
  test('due after the check-in time when not done today', () => {
    expect(isCheckinDue(new Date(2026, 11, 13, 20, 0), settings())).toBe(true)
    expect(isCheckinDue(new Date(2026, 11, 13, 19, 59), settings())).toBe(false)
  })

  test('not due once today is done or skipped, or without settings', () => {
    const now = new Date(2026, 11, 13, 21, 0)
    expect(isCheckinDue(now, settings({ lastCheckinDate: '2026-12-13' }))).toBe(false)
    expect(isCheckinDue(now, settings({ lastCheckinDate: '2026-12-12' }))).toBe(true)
    expect(isCheckinDue(now, undefined)).toBe(false)
  })
})

describe('accountsToCheck', () => {
  test('never-checked and stale accounts, oldest first, max 2, no archived', () => {
    const now = new Date('2026-12-13T12:00:00+08:00')
    const result = accountsToCheck(
      [
        account('fresh', '2026-12-12T12:00:00+08:00'),
        account('old', '2026-12-01T12:00:00+08:00'),
        account('older', '2026-11-01T12:00:00+08:00'),
        account('never', null),
        account('archived', null, true),
      ],
      now,
    )
    expect(result.map((a) => a.id)).toEqual(['never', 'older'])
  })

  test('an account checked exactly under 3 days ago is skipped', () => {
    const now = new Date('2026-12-13T12:00:00+08:00')
    expect(accountsToCheck([account('a', '2026-12-10T13:00:00+08:00')], now)).toEqual([])
  })
})

describe('nextStreak', () => {
  test('+1 after yesterday, else restarts at 1', () => {
    expect(nextStreak(settings({ lastCheckinDate: '2026-12-12', streak: 4 }), '2026-12-13')).toBe(5)
    expect(nextStreak(settings({ lastCheckinDate: '2026-12-10', streak: 4 }), '2026-12-13')).toBe(1)
    expect(nextStreak(settings({ lastCheckinDate: null, streak: 0 }), '2026-12-13')).toBe(1)
  })

  test('crosses month and year boundaries', () => {
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(nextStreak(settings({ lastCheckinDate: '2026-12-31', streak: 2 }), '2027-01-01')).toBe(3)
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('dayRecap', () => {
  const today = '2026-12-13'
  const entries = [
    expense('e1', 7500, 'lunch', '2026-12-13T12:00:00+08:00'),
    expense('e2', 15000, 'milktea', '2026-12-13T15:00:00+08:00'),
    expense('e3', 9900, 'milktea', '2026-12-12T15:00:00+08:00'),
  ]

  test('total, biggest category and wants vs first pinned jar', () => {
    const recap = dayRecap(
      entries,
      categories,
      [jar('Bike', 2, 100000), jar('Laptop', 1, 300000)],
      today,
    )
    expect(recap.total).toBe(22500)
    expect(recap.biggestCategory?.category.id).toBe('milktea')
    expect(recap.biggestCategory?.amount).toBe(15000)
    expect(recap.line).toBe("Today's wants ₱150 = 5% of Laptop")
  })

  test('empty line without a pinned jar or without wants', () => {
    expect(dayRecap(entries, categories, [jar('Laptop', null, 300000)], today).line).toBe('')
    expect(dayRecap(entries.slice(0, 1), categories, [jar('Laptop', 1, 300000)], today).line).toBe(
      '',
    )
  })

  test('voided entries are ignored', () => {
    const voided = {
      ...expense('v', 15000, 'milktea', '2026-12-13T16:00:00+08:00'),
      supersedes: 'e2',
      voided: true,
    }
    const recap = dayRecap([...entries, voided], categories, [], today)
    expect(recap.total).toBe(7500)
    expect(recap.biggestCategory?.category.id).toBe('lunch')
  })
})

describe('buildDailyReminderIcs', () => {
  test('one daily 10-minute VEVENT with title and URL', () => {
    const text = buildDailyReminderIcs('20:30', 'https://bums.example/checkin', {
      now: new Date(2026, 11, 13, 9, 0),
      uid: 'fixed',
    })
    const lines = text.split('\r\n')
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(lines).toContain('DTSTART:20261213T203000')
    expect(lines).toContain('DURATION:PT10M')
    expect(lines).toContain('RRULE:FREQ=DAILY')
    expect(lines).toContain('SUMMARY:BUMs check-in')
    expect(lines).toContain('URL:https://bums.example/checkin')
    expect(lines).toContain('UID:fixed@bums')
    expect(text.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true)
  })

  test('rejects a bad time', () => {
    expect(() => buildDailyReminderIcs('8pm', 'https://x')).toThrow()
  })
})
