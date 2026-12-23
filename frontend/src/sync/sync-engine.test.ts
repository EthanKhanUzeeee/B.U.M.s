import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { db } from '../data/db'
import { addEntry, upsert } from '../data/repo'
import { STORAGE_KEYS } from './config'
import { createFakeGoogle, installFakeGis, removeFakeGis, type FakeGoogle, type FakeGis } from './fake-google'
import { resetGoogleAuthForTests } from './google'
import { headerRow, toCells } from './rows'
import { countPending, getSyncStatus, resetSyncForTests, signIn, signOut, syncNow } from './sync-engine'

let google: FakeGoogle
let gis: FakeGis

async function seedCategory(id = 'cat-1', updatedAt?: string) {
  return upsert('categories', { id, name: 'Lunch', emoji: '🍱', kind: 'need', archived: false, updatedAt })
}

function signedIn() {
  window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
  resetSyncForTests()
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
  window.localStorage.clear()
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
  google = createFakeGoogle()
  vi.stubGlobal('fetch', google.fetch)
  gis = installFakeGis()
  resetGoogleAuthForTests()
  resetSyncForTests()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  removeFakeGis()
})

describe('push', () => {
  test('creates the sheet with contract headers, appends unsynced rows and marks them synced', async () => {
    signedIn()
    await seedCategory()
    await addEntry({ type: 'expense', amount: 7500, accountId: 'acc-1', categoryId: 'cat-1' })
    expect(await countPending()).toBe(2)

    const result = await syncNow()

    expect(result).toMatchObject({ pushed: 2, skipped: 0 })
    expect(window.localStorage.getItem(STORAGE_KEYS.sheetId)).toBe('sheet-1')
    for (const table of ['accounts', 'categories', 'presets', 'jars', 'entries', 'settings']) {
      expect(google.tabs.get(table)?.[0]).toEqual(headerRow(table as 'accounts'))
    }
    expect(google.tabs.get('categories')).toHaveLength(2)
    expect(google.tabs.get('entries')?.[1]?.[0]).toBe((await db.entries.toArray())[0].id)
    expect(await countPending()).toBe(0)
    expect(getSyncStatus()).toMatchObject({ phase: 'idle', email: 'owner@example.com' })
    expect(getSyncStatus().lastSyncedAt).not.toBeNull()
    expect(gis.prompts).toEqual([''])
  })

  test('updates the row whose id matches instead of appending a duplicate', async () => {
    signedIn()
    await seedCategory()
    await syncNow()
    const row = await db.categories.get('cat-1')
    await upsert('categories', { ...row!, name: 'Merienda' })

    await syncNow()

    const rows = google.tabs.get('categories')!
    expect(rows).toHaveLength(2)
    expect(rows[1][1]).toBe('Merienda')
    expect((await db.categories.get('cat-1'))?.synced).toBe(1)
  })

  test('finds an existing sheet instead of creating a second one', async () => {
    signedIn()
    google.sheetId = 'sheet-1'
    google.tabs.set('accounts', [headerRow('accounts')])
    google.tabs.set('categories', [headerRow('categories')])
    // Other tabs were deleted by hand; sync adds them back.
    await seedCategory()

    await syncNow()

    expect(google.requests.some((r) => r.method === 'POST' && r.path === '/v4/spreadsheets')).toBe(false)
    expect(google.tabs.get('entries')?.[0]).toEqual(headerRow('entries'))
    expect(google.tabs.get('categories')).toHaveLength(2)
  })
})

describe('pull', () => {
  test('applies newer remote rows, ignores older ones and never deletes local rows', async () => {
    signedIn()
    await seedCategory('cat-old', '2026-12-13T20:00:00+08:00')
    await seedCategory('cat-new', '2026-12-13T20:00:00+08:00')
    await seedCategory('cat-local-only', '2026-12-13T20:00:00+08:00')
    await syncNow()

    const rows = google.tabs.get('categories')!
    const indexOf = (id: string) => rows.findIndex((row) => row[0] === id)
    rows[indexOf('cat-new')] = toCells('categories', {
      ...(await db.categories.get('cat-new'))!,
      name: 'Remote newer',
      updatedAt: '2099-01-01T08:00:00+08:00',
    })
    rows[indexOf('cat-old')] = toCells('categories', {
      ...(await db.categories.get('cat-old'))!,
      name: 'Remote older',
      updatedAt: '2026-12-12T08:00:00+08:00',
    })
    rows.push(
      toCells('categories', {
        id: 'cat-remote',
        name: 'From laptop',
        emoji: '💻',
        kind: 'want',
        archived: false,
        updatedAt: '2099-01-01T09:00:00+08:00',
      }),
    )

    const result = await syncNow()

    expect(result?.pulled).toBe(2)
    expect((await db.categories.get('cat-new'))?.name).toBe('Remote newer')
    expect((await db.categories.get('cat-old'))?.name).toBe('Lunch')
    expect(await db.categories.get('cat-remote')).toMatchObject({ name: 'From laptop', synced: 1 })
    expect(await db.categories.get('cat-local-only')).toBeDefined()
    expect(await countPending()).toBe(0)
  })

  test('skips and counts malformed remote rows', async () => {
    signedIn()
    await syncNow()
    google.tabs.get('jars')!.push(['jar-bad', 'Bad', '🫙', 12.5, '', '', false, '2026-12-14T09:00:00+08:00'])
    google.tabs.get('entries')!.push(['ent-bad', 'gift', 100])
    google.tabs.get('entries')!.push([]) // blank row: ignored, not counted

    const result = await syncNow()

    expect(result?.skipped).toBe(2)
    expect(getSyncStatus().skipped).toBe(2)
    expect(await db.jars.count()).toBe(0)
    expect(await db.entries.count()).toBe(0)
  })
})

describe('deleted jars', () => {
  test('extends an old jars header and keeps a deleted jar deleted after push and pull', async () => {
    signedIn()
    google.sheetId = 'sheet-1'
    google.tabs.set('jars', [
      headerRow('jars').slice(0, 8),
      ['jar-1', 'Trip', 'jar', 1000, '', 1, false, '2026-12-14T09:00:00+08:00'],
    ])

    await syncNow()

    expect(google.tabs.get('jars')![0]).toEqual(headerRow('jars'))
    const pulled = (await db.jars.get('jar-1'))!
    expect(pulled.deleted).toBe(false)

    await upsert('jars', { ...pulled, archived: true, pinOrder: null, deleted: true })
    await syncNow()
    expect(google.tabs.get('jars')).toHaveLength(2)
    expect(google.tabs.get('jars')![1][8]).toBe(true)

    await db.jars.clear()
    await syncNow()
    expect(await db.jars.get('jar-1')).toMatchObject({ deleted: true, archived: true, pinOrder: null })
  })
})

describe('failures and coalescing', () => {
  test('offline leaves rows unsynced without throwing, then the next trigger pushes them', async () => {
    signedIn()
    await seedCategory()
    google.offline = true

    await expect(syncNow()).resolves.toBeNull()
    expect(getSyncStatus().phase).toBe('offline')
    expect(await countPending()).toBe(1)

    google.offline = false
    await syncNow()
    expect(await countPending()).toBe(0)
  })

  test('a 401 re-requests the token once and retries', async () => {
    signedIn()
    await seedCategory()
    await syncNow()
    expect(gis.prompts).toHaveLength(1)

    await upsert('categories', { ...(await db.categories.get('cat-1'))!, name: 'Retry' })
    google.unauthorizedNext = 1
    await syncNow()

    expect(gis.prompts).toEqual(['', ''])
    expect(await countPending()).toBe(0)
  })

  test('two 401s in a row ask the user to sign in again and keep rows unsynced', async () => {
    signedIn()
    await seedCategory()
    google.unauthorizedNext = 2

    await syncNow()

    expect(getSyncStatus().phase).toBe('needs-auth')
    expect(await countPending()).toBe(1)
  })

  test('concurrent sync calls are coalesced', async () => {
    signedIn()
    await seedCategory()

    const first = syncNow()
    const second = syncNow()
    expect(second).toBe(first)
    await first

    const creates = google.requests.filter((r) => r.method === 'POST' && r.path === '/v4/spreadsheets')
    expect(creates).toHaveLength(1)
  })

  test('does nothing when signed out', async () => {
    await seedCategory()
    await expect(syncNow()).resolves.toBeNull()
    expect(google.requests).toHaveLength(0)
  })
})

describe('sign in and out', () => {
  test('sign in stores the email for display and runs a first sync', async () => {
    await seedCategory()

    await signIn()

    expect(gis.prompts[0]).toBe('select_account')
    expect(window.localStorage.getItem(STORAGE_KEYS.email)).toBe('owner@example.com')
    expect(getSyncStatus().email).toBe('owner@example.com')
    expect(await countPending()).toBe(0)
    // The token itself is never persisted.
    expect(Object.values({ ...window.localStorage }).join(' ')).not.toContain('token-')
  })

  test('sign out revokes the token and keeps local data', async () => {
    await seedCategory()
    await signIn()

    await signOut()

    expect(gis.revoked).toEqual(['token-1'])
    expect(getSyncStatus().email).toBeNull()
    expect(window.localStorage.getItem(STORAGE_KEYS.sheetId)).toBeNull()
    expect(await db.categories.count()).toBe(1)
  })
})
