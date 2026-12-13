import { beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { addEntry, upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'
import { exportBackup, parseBackup, restoreBackup } from './backup'

async function seedSample(): Promise<void> {
  await upsert('accounts', {
    id: 'acc-cash',
    name: 'Cash',
    kind: 'cash',
    emoji: '💵',
    openingBalance: 100000,
    lastCheckedAt: null,
    archived: false,
  })
  await upsert('categories', { id: 'cat-lunch', name: 'Lunch', emoji: '🍱', kind: 'need', archived: false })
  await upsert('settings', createDefaultSettings())
  await addEntry({ id: 'e1', type: 'expense', amount: 7500, accountId: 'acc-cash', categoryId: 'cat-lunch' })
}

async function backupText(mutate?: (tables: Record<string, Record<string, unknown>[]>) => void) {
  const backup = await exportBackup()
  const copy = JSON.parse(JSON.stringify(backup)) as { tables: Record<string, Record<string, unknown>[]> }
  mutate?.(copy.tables)
  return JSON.stringify(copy)
}

describe('backup import validation', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
    await seedSample()
  })

  test('rejects an entry with an unknown type and leaves data unchanged', async () => {
    const before = await db.entries.toArray()
    const text = await backupText((t) => {
      t.entries![0]!.type = 'gift'
    })

    const result = parseBackup(text)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/entries has a bad "type": it must be one of/)
    expect(await db.entries.toArray()).toEqual(before)
  })

  test('rejects a bad account kind, verdict and settings id', async () => {
    const badKind = parseBackup(await backupText((t) => (t.accounts![0]!.kind = 'crypto')))
    const badVerdict = parseBackup(await backupText((t) => (t.entries![0]!.verdict = 'maybe')))
    const badSettings = parseBackup(await backupText((t) => (t.settings![0]!.id = 'other')))

    expect(badKind).toMatchObject({ ok: false, error: expect.stringContaining('"kind"') })
    expect(badVerdict).toMatchObject({ ok: false, error: expect.stringContaining('"verdict"') })
    expect(badSettings).toMatchObject({ ok: false, error: expect.stringContaining('"id"') })
  })

  test('rejects float and negative money amounts', async () => {
    const floatAmount = parseBackup(await backupText((t) => (t.entries![0]!.amount = 75.5)))
    const negativeAmount = parseBackup(await backupText((t) => (t.entries![0]!.amount = -100)))
    const floatOpening = parseBackup(await backupText((t) => (t.accounts![0]!.openingBalance = 10.25)))

    expect(floatAmount).toMatchObject({ ok: false, error: expect.stringContaining('whole number of centavos') })
    expect(negativeAmount).toMatchObject({ ok: false, error: expect.stringContaining('0 or more') })
    expect(floatOpening).toMatchObject({ ok: false, error: expect.stringContaining('"openingBalance"') })
  })

  test('a valid export round-trips through parse and restore', async () => {
    const exported = await exportBackup()
    const result = parseBackup(JSON.stringify(exported))
    expect(result.ok).toBe(true)
    if (!result.ok) return

    await Promise.all(db.tables.map((table) => table.clear()))
    await restoreBackup(result.backup)

    expect(await db.accounts.toArray()).toEqual(exported.tables.accounts)
    expect(await db.categories.toArray()).toEqual(exported.tables.categories)
    expect(await db.entries.toArray()).toEqual(exported.tables.entries)
    expect(await db.settings.toArray()).toEqual(exported.tables.settings)
  })
})
