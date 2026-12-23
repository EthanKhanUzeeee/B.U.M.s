import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { SettingsScreen } from '../screens/SettingsScreen'
import { STORAGE_KEYS } from './config'
import { installFakeGis, removeFakeGis } from './fake-google'
import { resetGoogleAuthForTests } from './google'
import { resetSyncForTests, syncNow } from './sync-engine'
import { SyncStatusDot } from './SyncStatusDot'
import { syncDotState } from './use-sync'

function renderSettings() {
  return render(
    <MemoryRouter>
      <SettingsScreen />
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
  window.localStorage.clear()
  resetSyncForTests()
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  removeFakeGis()
})

describe('Google sync settings', () => {
  test('missing client ID shows the setup message and no sign-in button', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    renderSettings()
    expect(await screen.findByText('Add VITE_GOOGLE_CLIENT_ID to .env')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).not.toBeInTheDocument()
  })

  test('with a client ID and no account shows Sign in with Google', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    renderSettings()
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument()
  })

  test('without a token shows Sign in again in place of Sync now, and it asks Google once', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    resetGoogleAuthForTests()
    const gis = installFakeGis()
    gis.outcome = 'popup_closed'
    renderSettings()

    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    const again = await screen.findByRole('button', { name: 'Sign in again' })
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument()
    expect(gis.prompts).toHaveLength(0)

    fireEvent.click(again)
    expect(await screen.findByText('Google sign-in was cancelled.')).toBeInTheDocument()
    await syncNow()
    expect(gis.prompts).toEqual(['select_account'])
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeEnabled()
  })

  test('signed in shows the email, last synced, pending count, Sync now and Sign out', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    await upsert('categories', { id: 'c', name: 'Lunch', emoji: '🍱', kind: 'need', archived: false })

    renderSettings()

    expect(screen.getByText('Signed in as owner@example.com')).toBeInTheDocument()
    expect(screen.getByText('Last synced: Never')).toBeInTheDocument()
    expect(await screen.findByText('1 waiting to sync')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})

describe('sync status dot', () => {
  test('labels follow online state and pending count', () => {
    expect(syncDotState(true, 0).label).toBe('Synced')
    expect(syncDotState(true, 3).label).toBe('3 waiting to sync')
    expect(syncDotState(false, 3).label).toBe('Offline')
    expect(syncDotState(true, 0, true).label).toBe('Sign in to sync')
    expect(syncDotState(false, 0, true).label).toBe('Offline')
  })

  test('reads Sign in to sync once a sync finds no token', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    window.localStorage.setItem(STORAGE_KEYS.email, 'owner@example.com')
    resetSyncForTests()
    resetGoogleAuthForTests()
    render(
      <MemoryRouter>
        <SyncStatusDot />
      </MemoryRouter>,
    )

    await syncNow()

    expect(await screen.findByRole('link', { name: 'Sign in to sync' })).toBeInTheDocument()
  })

  test('links to settings with an accessible label', async () => {
    await upsert('categories', { id: 'c', name: 'Lunch', emoji: '🍱', kind: 'need', archived: false })
    render(
      <MemoryRouter>
        <SyncStatusDot />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('link', { name: '1 waiting to sync' })).toHaveAttribute('href', '/settings')
  })
})
