import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from '../App'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'

async function seedSetupDone() {
  await upsert('settings', { ...createDefaultSettings(), setupDone: true })
}

beforeEach(async () => {
  // These tests are about the shell, so a developer's .env must not put the login screen in front.
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
  await Promise.all(db.tables.map((table) => table.clear()))
  await seedSetupDone()
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('AppLayout navigation shell', () => {
  test('exposes every destination in the shared navigation, including the sidebar-only ones', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Home' })

    const nav = within(screen.getByRole('navigation', { name: 'Primary navigation' }))

    expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(nav.getByRole('link', { name: 'Activity' })).toHaveAttribute('href', '/activity')
    expect(nav.getByRole('link', { name: 'Jars' })).toHaveAttribute('href', '/jars')
    expect(nav.getByRole('link', { name: 'Insights' })).toHaveAttribute('href', '/insights')
    expect(nav.getByRole('link', { name: 'Accounts' })).toHaveAttribute('href', '/accounts')
    expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  test('marks the current route as the active navigation link', async () => {
    render(
      <MemoryRouter initialEntries={['/jars']}>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Jars' })

    const nav = within(screen.getByRole('navigation', { name: 'Primary navigation' }))

    expect(nav.getByRole('link', { name: 'Jars' })).toHaveClass('text-fg')
    expect(nav.getByRole('link', { name: 'Home' })).not.toHaveClass('text-fg')
  })

  test('the sidebar "+ Add" button opens the quick-add dialog', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Home' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Expense/i })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('hides the whole navigation on setup and check-in routes', async () => {
    render(
      <MemoryRouter initialEntries={['/setup']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Setup' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument()
  })
})
