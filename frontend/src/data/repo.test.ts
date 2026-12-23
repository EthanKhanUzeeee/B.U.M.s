import { beforeEach, describe, expect, test } from 'vitest'
import { db } from './db'
import { liveEntries } from './ledger'
import {
  addEntry,
  deleteAccount,
  editEntry,
  restoreAccount,
  upsert,
  voidEntry,
} from './repo'
import { createDefaultSettings, starterCategories, starterPresets } from './seed'

describe('repo and IndexedDB persistence', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  test('addEntry fills id, updatedAt, synced = 0, and defaults', async () => {
    const created = await addEntry({
      type: 'expense',
      amount: 7500,
      accountId: 'acc-cash',
      categoryId: 'cat-lunch',
    })

    expect(created.id).toBeTruthy()
    expect(created.synced).toBe(0)
    expect(created.voided).toBe(false)
    expect(created.supersedes).toBeNull()
    expect(created.fee).toBe(0)
    expect(created.note).toBe('')
    expect(created.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/)

    const stored = await db.entries.get(created.id)
    expect(stored).toEqual(created)
  })

  test('editEntry appends a superseding entry and never mutates the original', async () => {
    const original = await addEntry({
      type: 'expense',
      amount: 7500,
      accountId: 'acc-cash',
      note: 'Lunch',
    })

    const edited = await editEntry(original.id, { amount: 9000, note: 'Lunch + drink' })

    expect(edited.id).not.toBe(original.id)
    expect(edited.supersedes).toBe(original.id)
    expect(edited.amount).toBe(9000)
    expect(edited.note).toBe('Lunch + drink')
    expect(edited.synced).toBe(0)

    const all = await db.entries.toArray()
    expect(all).toHaveLength(2)

    const originalInDb = await db.entries.get(original.id)
    expect(originalInDb).toEqual(original)

    const live = liveEntries(all)
    expect(live).toHaveLength(1)
    expect(live[0]?.id).toBe(edited.id)
  })

  test('voidEntry appends a voided superseding entry and leaves the original intact', async () => {
    const original = await addEntry({
      type: 'income',
      amount: 50000,
      accountId: 'acc-bank',
    })

    const voided = await voidEntry(original.id)

    expect(voided.id).not.toBe(original.id)
    expect(voided.supersedes).toBe(original.id)
    expect(voided.voided).toBe(true)
    expect(voided.synced).toBe(0)

    const all = await db.entries.toArray()
    expect(all).toHaveLength(2)

    const originalInDb = await db.entries.get(original.id)
    expect(originalInDb?.voided).toBe(false)

    expect(liveEntries(all)).toHaveLength(0)
    await expect(voidEntry('missing-id')).rejects.toThrow()
  })

  test('void with an original id acts on the latest version after an edit', async () => {
    const original = await addEntry({ type: 'expense', amount: 15000, accountId: 'acc-cash' })
    const edited = await editEntry(original.id, { verdict: 'regret' })

    const voided = await voidEntry(original.id)

    expect(voided.supersedes).toBe(edited.id)
    expect(voided.verdict).toBe('regret')
    expect(liveEntries(await db.entries.toArray())).toHaveLength(0)
  })

  test('edit with an original id applies on top of earlier edits', async () => {
    const original = await addEntry({ type: 'expense', amount: 7500, accountId: 'acc-cash' })
    const first = await editEntry(original.id, { verdict: 'worth' })

    const second = await editEntry(original.id, { amount: 9000 })

    expect(second.supersedes).toBe(first.id)
    const live = liveEntries(await db.entries.toArray())
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({ id: second.id, amount: 9000, verdict: 'worth' })
  })

  test('void on a head id still works and any id in the chain gives the same result', async () => {
    const original = await addEntry({ type: 'income', amount: 50000, accountId: 'acc-bank' })
    const head = await editEntry(original.id, { note: 'Allowance' })

    const voided = await voidEntry(head.id)

    expect(voided.supersedes).toBe(head.id)
    expect(liveEntries(await db.entries.toArray())).toHaveLength(0)
    await expect(editEntry('missing-id', { amount: 1 })).rejects.toThrow()
  })

  test('upsert writes to non-ledger tables with updatedAt and synced = 0', async () => {
    const account = await upsert('accounts', {
      id: 'acc-1',
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      openingBalance: 100000,
      lastCheckedAt: null,
      archived: false,
      synced: 1,
    })

    expect(account.synced).toBe(0)
    expect(await db.accounts.get('acc-1')).toEqual(account)

    const defaults = createDefaultSettings()
    const savedSettings = await upsert('settings', { ...defaults, setupDone: true, synced: 1 })
    expect(savedSettings.id).toBe('settings')
    expect(savedSettings.setupDone).toBe(true)
    expect(savedSettings.synced).toBe(0)
    expect(await db.settings.get('settings')).toEqual(savedSettings)
  })
})

describe('deleting an account', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  const account = (id: string) =>
    upsert('accounts', {
      id,
      name: id,
      kind: 'cash',
      emoji: 'cash',
      openingBalance: 1000,
      lastCheckedAt: null,
      archived: false,
    })

  const preset = (id: string, accountId: string, archived = false) =>
    upsert('presets', {
      id,
      name: id,
      emoji: 'lunch',
      categoryId: 'cat',
      amount: 100,
      accountId,
      useCount: 0,
      recentEdits: 0,
      archived,
    })

  const accountOf = async (presetId: string) => (await db.presets.get(presetId))?.accountId

  test('marks the account, moves active presets only, keeps entries, and restores', async () => {
    await Promise.all([account('a'), account('b')])
    await preset('live', 'a')
    await preset('old', 'a', true)
    await addEntry({ type: 'expense', amount: 100, accountId: 'a' })
    const entries = await db.entries.toArray()

    const snapshot = await deleteAccount('a', 'b')
    expect(snapshot).toMatchObject({ presetIds: ['live'], movedTo: 'b' })
    expect(await db.accounts.get('a')).toMatchObject({ archived: true, deleted: true, synced: 0 })
    expect(await accountOf('live')).toBe('b')
    expect(await accountOf('old')).toBe('a')

    await restoreAccount(snapshot)
    expect(await db.accounts.get('a')).toMatchObject({ archived: false, deleted: false })
    expect(await accountOf('live')).toBe('a')
    expect(await db.entries.toArray()).toEqual(entries)
  })

  test('undo leaves a preset that was edited to another account in between', async () => {
    await Promise.all([account('a'), account('b'), account('c')])
    await preset('live', 'a')
    const snapshot = await deleteAccount('a', 'b')
    await db.presets.update('live', { accountId: 'c' })

    await restoreAccount(snapshot)
    expect(await accountOf('live')).toBe('c')
  })

  test('refuses the only account and a bad move target without changing anything', async () => {
    await account('a')
    await expect(deleteAccount('a')).rejects.toThrow(/only account/)

    await account('b')
    await preset('live', 'a')
    await expect(deleteAccount('a')).rejects.toThrow(/another account/)
    await expect(deleteAccount('a', 'a')).rejects.toThrow(/another account/)
    expect(await db.accounts.get('a')).toMatchObject({ archived: false })
    expect(await accountOf('live')).toBe('a')
  })
})

describe('seed data', () => {
  test('provides the 8 starter categories and 4 starter presets', () => {
    expect(starterCategories.map((c) => [c.name, c.kind])).toEqual([
      ['Lunch', 'need'],
      ['Commute', 'need'],
      ['School', 'need'],
      ['Bills', 'need'],
      ['Snacks', 'want'],
      ['Entertainment', 'want'],
      ['Shopping', 'want'],
      ['Other', 'want'],
    ])

    const categoryIds = Object.fromEntries(starterCategories.map((c) => [c.name, c.id]))
    const presets = starterPresets('acc-cash', categoryIds)

    expect(
      presets.map((p) => ({
        emoji: p.emoji,
        name: p.name,
        amount: p.amount,
        accountId: p.accountId,
        categoryId: p.categoryId,
      })),
    ).toEqual([
      {
        emoji: 'lunch',
        name: 'Lunch',
        amount: 7500,
        accountId: 'acc-cash',
        categoryId: categoryIds.Lunch,
      },
      {
        emoji: 'bus',
        name: 'Jeep',
        amount: 1300,
        accountId: 'acc-cash',
        categoryId: categoryIds.Commute,
      },
      {
        emoji: 'coffee',
        name: 'Coffee',
        amount: 12000,
        accountId: 'acc-cash',
        categoryId: categoryIds.Snacks,
      },
      {
        emoji: 'milktea',
        name: 'Milk tea',
        amount: 15000,
        accountId: 'acc-cash',
        categoryId: categoryIds.Snacks,
      },
    ])
  })
})
