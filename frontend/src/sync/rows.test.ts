import { describe, expect, test } from 'vitest'
import type { Account, Category, Entry, Jar, Preset, Settings } from '../data/types'
import { COLUMNS, SYNC_TABLES, fromCells, headerRow, isNewer, toCells, type SyncTable } from './rows'

const accounts: Account = {
  id: 'acc-1',
  name: 'GCash',
  kind: 'ewallet',
  emoji: '📱',
  openingBalance: -2550,
  lastCheckedAt: null,
  archived: false,
  deleted: false,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}
const categories: Category = {
  id: 'cat-1',
  name: 'Milk tea',
  emoji: '🧋',
  kind: 'want',
  archived: true,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}
const presets: Preset = {
  id: 'pre-1',
  name: 'Jeep',
  emoji: '🚌',
  categoryId: 'cat-2',
  amount: 1300,
  accountId: 'acc-1',
  useCount: 4,
  recentEdits: 0,
  archived: false,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}
const jars: Jar = {
  id: 'jar-1',
  name: 'Laptop',
  emoji: '💻',
  target: 4500000,
  deadline: '2027-03-01',
  pinOrder: 2,
  archived: false,
  deleted: false,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}
const entries: Entry = {
  id: 'ent-1',
  type: 'adjustment',
  amount: 0,
  delta: -7550,
  accountId: 'acc-1',
  toAccountId: null,
  fee: 0,
  categoryId: null,
  jarId: null,
  presetId: null,
  note: 'unlogged',
  verdict: 'regret',
  occurredAt: '2026-12-13T19:00:00+08:00',
  supersedes: null,
  voided: true,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}
const settings: Settings = {
  id: 'settings',
  checkinTime: '20:00',
  alertThreshold: 10000,
  alertsPerDay: 3,
  lastCheckinDate: null,
  streak: 5,
  setupDone: true,
  updatedAt: '2026-12-13T20:05:00+08:00',
  synced: 0,
}

const SAMPLES: Record<SyncTable, object> = { accounts, categories, presets, jars, entries, settings }

// What Sheets returns for a RAW write read back unformatted: trailing empty cells are dropped.
function readBack(cells: unknown[]): unknown[] {
  const copy = [...cells]
  while (copy.length > 0 && copy[copy.length - 1] === '') copy.pop()
  return copy
}

describe('row serialization', () => {
  test.each(SYNC_TABLES)('%s round-trips through sheet cells without the synced flag', (table) => {
    const { synced: _synced, ...expected } = SAMPLES[table] as { synced: number }
    const cells = toCells(table, SAMPLES[table])
    expect(cells).toHaveLength(COLUMNS[table].length)
    expect(headerRow(table)).not.toContain('synced')
    expect(headerRow(table)[0]).toBe('id')
    expect(fromCells(table, readBack(cells))).toEqual(expected)
  })

  test('writes booleans as TRUE/FALSE cells, nulls as empty and money as integers', () => {
    const cells = toCells('entries', entries)
    const at = (name: string) => cells[headerRow('entries').indexOf(name)]
    expect(at('voided')).toBe(true)
    expect(at('toAccountId')).toBe('')
    expect(at('delta')).toBe(-7550)
    expect(Number.isInteger(at('amount'))).toBe(true)
  })

  test('accepts TRUE/FALSE text and numeric text from hand-edited cells', () => {
    const cells = readBack(toCells('jars', jars)).map((cell) =>
      typeof cell === 'boolean' ? (cell ? 'TRUE' : 'FALSE') : typeof cell === 'number' ? String(cell) : cell,
    )
    expect(fromCells('jars', cells)).toMatchObject({ target: 4500000, pinOrder: 2, archived: false })
  })

  test('reads an old 8-cell jar row, and anything but TRUE, as not deleted', () => {
    const old = ['jar-1', 'Laptop', 'jar', 1000, '', '', false, '2026-12-14T09:00:00+08:00']
    expect(fromCells('jars', old)).toMatchObject({ id: 'jar-1', deleted: false })
    for (const cell of ['', 'FALSE', 'yes', 1]) {
      expect(fromCells('jars', [...old, cell])).toMatchObject({ deleted: false })
    }
    for (const cell of [true, 'TRUE']) {
      expect(fromCells('jars', [...old, cell])).toMatchObject({ deleted: true })
    }
    expect(headerRow('jars').at(-1)).toBe('deleted')
  })

  test('reads an old 8-cell account row as not deleted', () => {
    const old = ['acc-1', 'Cash', 'cash', 'cash', 1000, '', false, '2026-12-14T09:00:00+08:00']
    expect(fromCells('accounts', old)).toMatchObject({ id: 'acc-1', deleted: false })
    expect(fromCells('accounts', [...old, 'TRUE'])).toMatchObject({ deleted: true })
    expect(headerRow('accounts').at(-1)).toBe('deleted')
  })

  test('rejects malformed rows', () => {
    const good = toCells('presets', presets)
    const withCell = (name: string, value: unknown) => {
      const copy: unknown[] = [...good]
      copy[headerRow('presets').indexOf(name)] = value
      return copy
    }
    expect(fromCells('presets', withCell('amount', 12.5))).toBeNull()
    expect(fromCells('presets', withCell('amount', -1))).toBeNull()
    expect(fromCells('presets', withCell('archived', 'maybe'))).toBeNull()
    expect(fromCells('presets', withCell('id', ''))).toBeNull()
    expect(fromCells('presets', withCell('updatedAt', ''))).toBeNull()
    expect(fromCells('accounts', ['acc', 'Cash', 'crypto', '💵', 0, '', false, 'x'])).toBeNull()
    expect(fromCells('jars', ['j', 'J', '🫙', 1, '', 4, false, 'x'])).toBeNull()
  })

  test('compares timestamps by instant across offsets', () => {
    expect(isNewer('2026-12-13T13:00:00+00:00', '2026-12-13T20:00:00+08:00')).toBe(true)
    expect(isNewer('2026-12-13T20:00:00+08:00', '2026-12-13T12:00:00+00:00')).toBe(false)
  })
})
