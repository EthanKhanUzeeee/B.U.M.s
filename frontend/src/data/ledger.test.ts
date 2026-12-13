import { describe, expect, test } from 'vitest'
import {
  accountBalance,
  freeToSpend,
  jarSaved,
  liveEntries,
  spendingBetween,
  totalBalance,
} from './ledger'
import type { Account, Entry, Jar } from './types'

const TS = '2026-12-13T12:00:00+08:00'

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-1',
    name: 'Cash',
    kind: 'cash',
    emoji: '💵',
    openingBalance: 100000,
    lastCheckedAt: null,
    archived: false,
    updatedAt: TS,
    synced: 0,
    ...overrides,
  }
}

function makeJar(overrides: Partial<Jar> = {}): Jar {
  return {
    id: 'jar-1',
    name: 'Laptop',
    emoji: '💻',
    target: 500000,
    deadline: null,
    pinOrder: 1,
    archived: false,
    updatedAt: TS,
    synced: 0,
    ...overrides,
  }
}

function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'entry-1',
    type: 'expense',
    amount: 0,
    delta: null,
    accountId: 'acc-1',
    toAccountId: null,
    fee: 0,
    categoryId: null,
    jarId: null,
    presetId: null,
    note: '',
    verdict: null,
    occurredAt: TS,
    supersedes: null,
    voided: false,
    updatedAt: TS,
    synced: 0,
    ...overrides,
  }
}

describe('liveEntries', () => {
  test('drops superseded chains and voided entries without mutating input', () => {
    const e1 = makeEntry({ id: 'e1', amount: 1000 })
    const e2 = makeEntry({ id: 'e2', amount: 1500, supersedes: 'e1' })
    const e3 = makeEntry({ id: 'e3', amount: 2000 })
    const e4 = makeEntry({ id: 'e4', amount: 2000, supersedes: 'e3', voided: true })
    const e5 = makeEntry({ id: 'e5', amount: 3000 })
    const input = [e1, e2, e3, e4, e5]

    const live = liveEntries(input)

    expect(live.map((e) => e.id)).toEqual(['e2', 'e5'])
    expect(input).toHaveLength(5)
  })
})

describe('accountBalance and totalBalance', () => {
  test('applies each entry type accurately to accountBalance', () => {
    const cash = makeAccount({ id: 'cash', openingBalance: 100000 })
    const gcash = makeAccount({ id: 'gcash', name: 'GCash', kind: 'ewallet', openingBalance: 50000 })

    const entries: Entry[] = [
      makeEntry({ id: '1', type: 'expense', accountId: 'cash', amount: 7500 }),
      makeEntry({ id: '2', type: 'income', accountId: 'cash', amount: 25000 }),
      makeEntry({
        id: '3',
        type: 'transfer',
        accountId: 'cash',
        toAccountId: 'gcash',
        amount: 20000,
        fee: 1500,
      }),
      makeEntry({ id: '4', type: 'adjustment', accountId: 'cash', delta: -500 }),
      makeEntry({ id: '5', type: 'adjustment', accountId: 'gcash', delta: 300 }),
      // Jar earmarks do not alter account balances
      makeEntry({ id: '6', type: 'jar_add', accountId: null, jarId: 'jar-1', amount: 10000 }),
      makeEntry({ id: '7', type: 'jar_withdraw', accountId: null, jarId: 'jar-1', amount: 2500 }),
      // Superseded and voided entries are ignored
      makeEntry({ id: '8', type: 'expense', accountId: 'cash', amount: 99999 }),
      makeEntry({
        id: '9',
        type: 'expense',
        accountId: 'cash',
        amount: 99999,
        supersedes: '8',
        voided: true,
      }),
    ]

    // Cash: 100000 - 7500 + 25000 - 20000 - 1500 - 500 = 95500
    expect(accountBalance(cash, entries)).toBe(95500)
    // GCash: 50000 + 20000 + 300 = 70300
    expect(accountBalance(gcash, entries)).toBe(70300)
  })

  test('transfer reduces totalBalance only by the fee and skips archived accounts', () => {
    const a1 = makeAccount({ id: 'a1', openingBalance: 100000 })
    const a2 = makeAccount({ id: 'a2', openingBalance: 50000 })
    const archived = makeAccount({ id: 'a3', openingBalance: 90000, archived: true })

    const entries: Entry[] = [
      makeEntry({
        id: 't1',
        type: 'transfer',
        accountId: 'a1',
        toAccountId: 'a2',
        amount: 40000,
        fee: 1500,
      }),
    ]

    expect(totalBalance([a1, a2, archived], entries)).toBe(148500)
  })
})

describe('jarSaved and freeToSpend', () => {
  test('subtracts non-archived jar earmarks from totalBalance', () => {
    const cash = makeAccount({ id: 'cash', openingBalance: 100000 })
    const laptopJar = makeJar({ id: 'j1', archived: false })
    const oldJar = makeJar({ id: 'j2', archived: true })

    const entries: Entry[] = [
      makeEntry({ id: '1', type: 'jar_add', jarId: 'j1', amount: 30000 }),
      makeEntry({ id: '2', type: 'jar_withdraw', jarId: 'j1', amount: 5000, note: 'emergency' }),
      makeEntry({ id: '3', type: 'jar_add', jarId: 'j2', amount: 20000 }),
    ]

    expect(jarSaved(laptopJar, entries)).toBe(25000)
    expect(jarSaved(oldJar, entries)).toBe(20000)
    expect(freeToSpend([cash], [laptopJar, oldJar], entries)).toBe(75000)
  })
})

describe('spendingBetween', () => {
  test('counts live expenses and transfer fees within the date range', () => {
    const entries: Entry[] = [
      makeEntry({
        id: '1',
        type: 'expense',
        amount: 7500,
        occurredAt: '2026-12-10T09:00:00+08:00',
      }),
      makeEntry({
        id: '2',
        type: 'transfer',
        amount: 50000,
        fee: 1500,
        toAccountId: 'acc-2',
        occurredAt: '2026-12-11T14:00:00+08:00',
      }),
      makeEntry({
        id: '3',
        type: 'income',
        amount: 100000,
        occurredAt: '2026-12-12T10:00:00+08:00',
      }),
      makeEntry({
        id: '4',
        type: 'jar_add',
        jarId: 'j1',
        amount: 20000,
        occurredAt: '2026-12-12T11:00:00+08:00',
      }),
      makeEntry({
        id: '5',
        type: 'adjustment',
        delta: -3000,
        occurredAt: '2026-12-12T12:00:00+08:00',
      }),
      makeEntry({
        id: '6',
        type: 'expense',
        amount: 5000,
        occurredAt: '2026-12-01T08:00:00+08:00',
      }),
      makeEntry({
        id: '7',
        type: 'expense',
        amount: 4000,
        occurredAt: '2026-12-12T15:00:00+08:00',
      }),
      makeEntry({
        id: '8',
        type: 'expense',
        amount: 4000,
        supersedes: '7',
        voided: true,
        occurredAt: '2026-12-12T15:05:00+08:00',
      }),
    ]

    expect(
      spendingBetween(entries, '2026-12-10T00:00:00+08:00', '2026-12-13T23:59:59+08:00'),
    ).toBe(9000)
    expect(spendingBetween(entries, '2026-12-10', '2026-12-13')).toBe(9000)
  })
})
