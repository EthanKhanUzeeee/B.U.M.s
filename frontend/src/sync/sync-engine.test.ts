import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { db } from '../data/db'
import { addEntry, upsert } from '../data/repo'
import { STORAGE_KEYS } from './config'
import { createFakeGoogle, installFakeGis, removeFakeGis, type FakeGoogle, type FakeGis } from './fake-google'
import { requestSignInToken, resetGoogleAuthForTests } from './google'
import { headerRow, toCells } from './rows'
import {
  countPending,
  getSyncStatus,
  resetSyncForTests,
  signIn,
  signOut,
  startSync,
  syncNow,
} from './sync-engine'

let google: FakeGoogle
let gis: FakeGis

async function seedCategory(id = 'cat-1', updatedAt?: string) {
  return upsert('categories', { id, name: 'Lunch', emoji: '🍱', kind: 'need', archived: false, updatedAt })
}

/** A linked device whose user has tapped sign-in on this page load. */
async function signedIn() {
  window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
  resetSyncForTests()
  await requestSignInToken()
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
    await signedIn()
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
    // Only the sign-in tap asked Google; the sync itself did not.
    expect(gis.prompts).toEqual(['select_account'])
  })

  test('updates the row whose id matches instead of appending a duplicate', async () => {
    await signedIn()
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
    await signedIn()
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
    await signedIn()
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
    await signedIn()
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
    await signedIn()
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
    await signedIn()
    await seedCategory()
    google.offline = true

    await expect(syncNow()).resolves.toBeNull()
    expect(getSyncStatus().phase).toBe('offline')
    expect(await countPending()).toBe(1)

    google.offline = false
    await syncNow()
    expect(await countPending()).toBe(0)
  })

  test('a 401 never opens Google; rows wait until the user signs in again', async () => {
    await signedIn()
    await seedCategory()
    await syncNow()
    expect(gis.prompts).toHaveLength(1)

    await upsert('categories', { ...(await db.categories.get('cat-1'))!, name: 'Retry' })
    google.unauthorizedNext = 1
    await syncNow()

    expect(gis.prompts).toHaveLength(1)
    expect(getSyncStatus().phase).toBe('needs-auth')
    expect(await countPending()).toBe(1)

    await signIn()
    expect(gis.prompts).toEqual(['select_account', 'select_account'])
    expect(await countPending()).toBe(0)
  })

  test('two 401s in a row ask the user to sign in again and keep rows unsynced', async () => {
    await signedIn()
    await seedCategory()
    google.unauthorizedNext = 2

    await syncNow()

    expect(getSyncStatus().phase).toBe('needs-auth')
    expect(await countPending()).toBe(1)
  })

  test('concurrent sync calls are coalesced', async () => {
    await signedIn()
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

describe('no popups outside a sign-in tap', () => {
  test('without a token, sync asks for sign-in and keeps rows pending', async () => {
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    await seedCategory()

    await expect(syncNow()).resolves.toBeNull()

    expect(getSyncStatus().phase).toBe('needs-auth')
    expect(await countPending()).toBe(1)
    expect(gis.prompts).toHaveLength(0)
    expect(google.requests).toHaveLength(0)
  })

  test('start, focus, visible, online and local writes never call requestAccessToken', async () => {
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    const stop = startSync()

    for (const fire of [
      () => window.dispatchEvent(new Event('focus')),
      () => document.dispatchEvent(new Event('visibilitychange')),
      () => window.dispatchEvent(new Event('online')),
    ]) {
      await syncNow()
      fire()
      await vi.waitFor(() => expect(getSyncStatus().phase).toBe('needs-auth'))
    }
    window.dispatchEvent(new Event('offline'))
    await seedCategory()
    // The write trigger is debounced by 2 s; it is what turns "offline" back into "needs-auth".
    await vi.waitFor(() => expect(getSyncStatus().phase).toBe('needs-auth'), { timeout: 4000 })
    stop()

    expect(gis.prompts).toHaveLength(0)
    expect(await countPending()).toBe(1)
  }, 10_000)
})

describe('account check', () => {
  async function linkedDevice() {
    await seedCategory()
    await signIn()
    resetSyncForTests()
    resetGoogleAuthForTests()
    await upsert('categories', { ...(await db.categories.get('cat-1'))!, name: 'Edited' })
    google.requests.length = 0
  }

  test('the same account keeps the sheet id and does not re-queue every row', async () => {
    await seedCategory('cat-2')
    await linkedDevice()

    await expect(signIn()).resolves.toBeNull()

    expect(google.requests.some((r) => r.path === '/drive/v3/files')).toBe(false)
    expect(window.localStorage.getItem(STORAGE_KEYS.sheetId)).toBe('sheet-1')
    expect(await countPending()).toBe(0)
  })

  test('a different account is revoked and nothing is synced or relinked', async () => {
    await linkedDevice()
    google.email = 'someone-else@example.com'

    const signingIn = signIn()
    // Closing the popup fires focus while the account is still being checked.
    const racing = syncNow()

    await expect(signingIn).resolves.toBe(
      'This device uses owner@example.com. Sign in with that account.',
    )
    await racing
    expect(gis.revoked).toHaveLength(1)
    expect(google.requests.map((r) => r.path)).toEqual(['/drive/v3/about'])
    expect(getSyncStatus()).toMatchObject({ email: 'owner@example.com', unlocked: false })
    expect(window.localStorage.getItem(STORAGE_KEYS.sheetId)).toBe('sheet-1')
    expect(await countPending()).toBe(1)

    await syncNow()
    expect(google.requests).toHaveLength(1)
  })

  test('a failed email lookup is a failed login when an email is linked', async () => {
    await linkedDevice()
    google.offline = true

    await expect(signIn()).resolves.toMatch(/Could not check which Google account/)

    google.offline = false
    await syncNow()
    expect(google.requests).toHaveLength(0)
    expect(getSyncStatus().unlocked).toBe(false)
    expect(await countPending()).toBe(1)
  })

  test('a linked label that is not an email accepts any account and is replaced', async () => {
    window.localStorage.setItem(STORAGE_KEYS.email, 'your Google account')
    resetSyncForTests()
    google.email = 'new@example.com'

    await expect(signIn()).resolves.toBeNull()

    expect(window.localStorage.getItem(STORAGE_KEYS.email)).toBe('new@example.com')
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
