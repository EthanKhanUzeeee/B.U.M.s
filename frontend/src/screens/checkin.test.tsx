import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'
import { localDate, previousDay } from '../features/checkin'
import { CheckInScreen } from './CheckInScreen'

function renderCheckIn() {
  return render(
    <MemoryRouter initialEntries={['/checkin']}>
      <Routes>
        <Route path="/checkin" element={<CheckInScreen />} />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const today = localDate()

async function seed() {
  await upsert('settings', {
    ...createDefaultSettings(),
    setupDone: true,
    lastCheckinDate: previousDay(today),
    streak: 2,
  })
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
  await upsert('presets', {
    id: 'pre-lunch',
    name: 'Lunch',
    emoji: '🍱',
    categoryId: 'cat-lunch',
    amount: 7500,
    accountId: 'acc-cash',
    useCount: 0,
    recentEdits: 0,
    archived: false,
  })
}

async function goToBalanceStep() {
  await screen.findByRole('button', { name: /Log Lunch/ })
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  return screen.findByLabelText('Real amount in Cash (₱)')
}

describe('CheckInScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
    await seed()
  })

  afterEach(() => {
    cleanup()
  })

  test('a mismatch adds one unlogged adjustment and finishing grows the streak', async () => {
    renderCheckIn()
    expect(screen.getByRole('heading', { name: 'Check-in' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()

    const input = await goToBalanceStep()
    fireEvent.change(input, { target: { value: '950' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'Day recap' })).toBeInTheDocument()
    const adjustments = (await db.entries.toArray()).filter((entry) => entry.type === 'adjustment')
    expect(adjustments).toHaveLength(1)
    expect(adjustments[0]).toMatchObject({ accountId: 'acc-cash', delta: -5000, note: 'unlogged' })
    expect((await db.accounts.get('acc-cash'))?.lastCheckedAt).not.toBeNull()
    expect(screen.getByTestId('recap-streak')).toHaveTextContent('3-day streak')

    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await screen.findByText('Home page')).toBeInTheDocument()
    const settings = await db.settings.get('settings')
    expect(settings?.lastCheckinDate).toBe(today)
    expect(settings?.streak).toBe(3)
  })

  test('a matching balance only sets lastCheckedAt', async () => {
    renderCheckIn()
    const input = await goToBalanceStep()
    fireEvent.change(input, { target: { value: '1,000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await screen.findByRole('heading', { name: 'Day recap' })
    expect(await db.entries.count()).toBe(0)
    expect((await db.accounts.get('acc-cash'))?.lastCheckedAt).not.toBeNull()
  })

  test('an invalid amount shows an inline error and saves nothing', async () => {
    renderCheckIn()
    const input = await goToBalanceStep()
    fireEvent.change(input, { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(await db.entries.count()).toBe(0)
    expect((await db.accounts.get('acc-cash'))?.lastCheckedAt).toBeNull()
  })

  test('tapping a preset logs an expense in step 1', async () => {
    renderCheckIn()
    fireEvent.click(await screen.findByRole('button', { name: /Log Lunch/ }))
    await waitFor(async () => expect(await db.entries.count()).toBe(1))
    expect(await screen.findByRole('list', { name: "Today's entries" })).toHaveTextContent('₱75.00')
  })

  test('skip for today sets the date without changing the streak', async () => {
    renderCheckIn()
    fireEvent.click(screen.getByRole('button', { name: 'Skip for today' }))
    expect(await screen.findByText('Home page')).toBeInTheDocument()
    const settings = await db.settings.get('settings')
    expect(settings?.lastCheckinDate).toBe(today)
    expect(settings?.streak).toBe(2)
  })
})
