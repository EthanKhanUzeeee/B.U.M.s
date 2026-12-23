import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from '../App'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'
import { GIS_SCRIPT_SRC, STORAGE_KEYS } from '../sync/config'
import {
  createFakeGoogle,
  installFakeGis,
  removeFakeGis,
  type FakeGoogle,
  type FakeGis,
} from '../sync/fake-google'
import { clearAccessToken, resetGoogleAuthForTests } from '../sync/google'
import { headerRow, toCells } from '../sync/rows'
import { getSyncStatus, resetSyncForTests, syncNow } from '../sync/sync-engine'

let google: FakeGoogle
let gis: FakeGis

function openApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

async function finishSetup() {
  await upsert('settings', { ...createDefaultSettings(), setupDone: true })
}

const signInButton = () => screen.getByRole('button', { name: 'Sign in with Google' })
const offlineButton = () => screen.queryByRole('button', { name: 'Continue offline' })

/** Hold every Google call except the account lookup until released. */
function holdSync() {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).includes('/about')) await held
    return google.fetch(input, init)
  })
  return () => release()
}

function setOnline(value: boolean) {
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(value)
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
  google = createFakeGoogle()
  vi.stubGlobal('fetch', google.fetch)
  gis = installFakeGis()
  resetGoogleAuthForTests()
  resetSyncForTests()
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  // A background sync left running would outlive the fetch stub and reach the real network.
  await syncNow()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  removeFakeGis()
  document.querySelectorAll(`script[src="${GIS_SCRIPT_SRC}"]`).forEach((script) => script.remove())
})

describe('login gate', () => {
  test('every route, including /setup, shows the login screen without asking Google', async () => {
    await finishSetup()
    for (const path of ['/', '/settings', '/setup', '/checkin']) {
      openApp(path)
      expect(signInButton()).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Setup' })).not.toBeInTheDocument()
      expect(offlineButton()).not.toBeInTheDocument()
      cleanup()
    }
    expect(gis.prompts).toHaveLength(0)
  })

  test('there is no gate when sync is not configured', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    await finishSetup()

    openApp()

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
  })

  test('one tap signs in and opens the deep link; the token is not stored', async () => {
    await finishSetup()
    openApp('/settings')

    fireEvent.click(signInButton())

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(gis.prompts).toEqual(['select_account'])
    const stored = [window.localStorage, window.sessionStorage].flatMap((s) => Object.values(s))
    expect(stored.join(' ')).not.toContain('token-')
  })

  test('a reload asks to log in again, coming back to the tab does not', async () => {
    await finishSetup()
    openApp()
    fireEvent.click(signInButton())
    await screen.findByRole('heading', { name: 'Home' })

    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()

    cleanup()
    await syncNow()
    resetGoogleAuthForTests()
    resetSyncForTests()
    openApp()
    expect(signInButton()).toBeInTheDocument()
  })

  test('an expired token keeps the screen and a half-typed value, with no popup', async () => {
    await finishSetup()
    openApp('/settings')
    fireEvent.click(signInButton())
    const threshold = await screen.findByLabelText('Alert on wants of at least (₱)')
    await act(async () => void (await syncNow()))
    fireEvent.change(threshold, { target: { value: '12' } })

    clearAccessToken()
    await act(async () => void (await syncNow()))

    expect(screen.getByLabelText('Alert on wants of at least (₱)')).toHaveValue('12')
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Sign in to sync' }).length).toBeGreaterThan(0)
    expect(gis.prompts).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(await screen.findByRole('button', { name: 'Sync now' })).toBeInTheDocument()
    expect(gis.prompts).toEqual(['select_account', 'select_account'])
    expect(getSyncStatus().phase).not.toBe('needs-auth')
  })

  test('Sign out returns to the login screen and keeps local data', async () => {
    await finishSetup()
    openApp('/settings')
    fireEvent.click(signInButton())

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument()
    expect(gis.revoked).toEqual(['token-1'])
    expect(window.localStorage.getItem(STORAGE_KEYS.email)).toBeNull()
    expect(await db.settings.count()).toBe(1)
  })
})

describe('first sync', () => {
  test('a new device waits for the first sync, so existing data shows instead of Setup', async () => {
    google.sheetId = 'sheet-1'
    google.tabs.set('settings', [
      headerRow('settings'),
      toCells('settings', {
        ...createDefaultSettings(),
        setupDone: true,
        updatedAt: '2026-12-20T09:00:00+08:00',
      }),
    ])
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).includes('batchGet')) await held
      return google.fetch(input, init)
    })
    openApp()

    fireEvent.click(signInButton())

    const loading = await screen.findByRole('button', { name: 'Loading your data…' })
    expect(loading).toBeDisabled()
    release()
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
  })

  test('a failed first sync still opens the app', async () => {
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (!String(input).includes('/about')) throw new TypeError('Failed to fetch')
      return google.fetch(input, init)
    })
    openApp()

    fireEvent.click(signInButton())

    expect(await screen.findByRole('heading', { name: 'Setup' })).toBeInTheDocument()
  })

  test('with setup done the app opens without waiting for the sync', async () => {
    await finishSetup()
    const release = holdSync()
    openApp()

    fireEvent.click(signInButton())

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    await vi.waitFor(() => expect(getSyncStatus().phase).toBe('syncing'))
    release()
  })

  test('signing out during the first background sync stays signed out', async () => {
    await finishSetup()
    const release = holdSync()
    openApp('/settings')
    fireEvent.click(signInButton())

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await screen.findByRole('button', { name: 'Sign in with Google' })
    await act(async () => {
      release()
      await syncNow()
    })

    expect(signInButton()).toBeInTheDocument()
    expect(getSyncStatus().unlocked).toBe(false)
  })
})

describe('failed logins', () => {
  test('a different account stays on the login screen and names the linked one', async () => {
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    google.email = 'someone-else@example.com'
    openApp()

    fireEvent.click(signInButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This device uses owner@example.com. Sign in with that account.',
    )
    expect(signInButton()).toBeEnabled()
    expect(gis.revoked).toEqual(['token-1'])
  })

  test.each([
    ['popup_closed', 'Google sign-in was cancelled.'],
    ['popup_failed_to_open', 'The Google popup was blocked. Allow popups, then try again.'],
  ] as const)('%s shows a message and the button works again', async (outcome, message) => {
    await finishSetup()
    gis.outcome = outcome
    openApp()

    fireEvent.click(signInButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(signInButton()).toBeEnabled()

    gis.outcome = 'grant'
    fireEvent.click(signInButton())
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(gis.prompts).toHaveLength(2)
  })

  test('a login that never answers is disabled while waiting, then times out', async () => {
    gis.outcome = 'silent'
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    openApp()

    fireEvent.click(signInButton())
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
    await act(async () => void (await vi.advanceTimersByTimeAsync(120_000)))

    expect(screen.getByRole('alert')).toHaveTextContent('Google sign-in timed out.')
    expect(signInButton()).toBeEnabled()
  })
})

describe('offline', () => {
  test('offline offers Continue offline, which opens the app with local data', async () => {
    await finishSetup()
    setOnline(false)
    openApp()

    fireEvent.click(offlineButton()!)

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(gis.prompts).toHaveLength(0)
  })

  test('a Google script that cannot load offers Continue offline while online', async () => {
    removeFakeGis()
    openApp()
    expect(offlineButton()).not.toBeInTheDocument()

    await act(async () => {
      document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`)!.dispatchEvent(new Event('error'))
    })

    expect(offlineButton()).toBeInTheDocument()
  })
})
