import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { freeToSpend, liveEntries } from '../data/ledger'
import { upsert } from '../data/repo'
import { HomeScreen } from './HomeScreen'

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <HomeScreen />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

async function seed() {
  await upsert('accounts', {
    id: 'acc-cash',
    name: 'Cash',
    kind: 'cash',
    emoji: '💵',
    openingBalance: 100000,
    lastCheckedAt: null,
    archived: false,
  })
  await upsert('categories', {
    id: 'cat-lunch',
    name: 'Lunch',
    emoji: '🍱',
    kind: 'need',
    archived: false,
  })
  await upsert('presets', {
    id: 'pre-lunch',
    name: 'Lunch',
    emoji: '🍱',
    categoryId: 'cat-lunch',
    amount: 7500,
    accountId: 'acc-cash',
    useCount: 1,
    recentEdits: 0,
    archived: false,
  })
  await upsert('presets', {
    id: 'pre-jeep',
    name: 'Jeep',
    emoji: '🚌',
    categoryId: 'cat-lunch',
    amount: 1300,
    accountId: 'acc-cash',
    useCount: 5,
    recentEdits: 0,
    archived: false,
  })
  await upsert('jars', {
    id: 'jar-laptop',
    name: 'Laptop',
    emoji: '💻',
    target: 50000,
    deadline: null,
    pinOrder: 1,
    archived: false,
  })
}

async function currentFree() {
  const [accounts, jars, entries] = await Promise.all([
    db.accounts.toArray(),
    db.jars.toArray(),
    db.entries.toArray(),
  ])
  return freeToSpend(accounts, jars, entries)
}

describe('HomeScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
    await seed()
  })

  afterEach(() => {
    cleanup()
  })

  test('shows free to spend, pinned jars and presets sorted by use', async () => {
    renderHome()

    expect(await screen.findByText('Laptop')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByTestId('free-to-spend')).toHaveTextContent('₱1,000.00'),
    )
    expect(screen.getByTestId('total-balance')).toHaveTextContent('Total ₱1,000.00')
    expect(screen.getByTestId('spent-today')).toHaveTextContent('Spent today ₱0.00')

    const tiles = screen.getAllByRole('button', { name: /^Log / })
    expect(tiles.map((tile) => tile.getAttribute('aria-label'))).toEqual([
      'Log Jeep ₱13.00',
      'Log Lunch ₱75.00',
    ])
    expect(document.querySelector('[data-slot="checkin-card"]')).not.toBeNull()

    // Two "+ Custom" controls exist (desktop header button and mobile tile); both add an expense.
    fireEvent.click(screen.getAllByRole('button', { name: /\+ Custom/ })[0])
    expect(screen.getByTestId('location')).toHaveTextContent('/?add=expense')
  })

  test('tapping a preset creates one expense and lowers freeToSpend; Undo voids it', async () => {
    renderHome()

    fireEvent.click(await screen.findByRole('button', { name: 'Log Lunch ₱75.00' }))

    await waitFor(async () => {
      expect(await db.entries.count()).toBe(1)
    })
    const [entry] = await db.entries.toArray()
    expect(entry).toMatchObject({
      type: 'expense',
      amount: 7500,
      accountId: 'acc-cash',
      categoryId: 'cat-lunch',
      presetId: 'pre-lunch',
      voided: false,
    })
    expect(await currentFree()).toBe(92500)
    await waitFor(() =>
      expect(screen.getByTestId('free-to-spend')).toHaveTextContent('₱925.00'),
    )
    expect(screen.getByTestId('spent-today')).toHaveTextContent('Spent today ₱75.00')
    expect((await db.presets.get('pre-lunch'))?.useCount).toBe(2)

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    await waitFor(async () => {
      expect(liveEntries(await db.entries.toArray())).toHaveLength(0)
    })
    expect(await currentFree()).toBe(100000)
    await waitFor(() =>
      expect(screen.getByTestId('free-to-spend')).toHaveTextContent('₱1,000.00'),
    )
  })

  test('Edit after a tap appends a replacement entry with the new amount', async () => {
    renderHome()

    fireEvent.click(await screen.findByRole('button', { name: 'Log Lunch ₱75.00' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))

    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '90' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }))

    await waitFor(async () => {
      expect(await db.entries.count()).toBe(2)
    })
    const live = liveEntries(await db.entries.toArray())
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({ amount: 9000 })
    expect(live[0].supersedes).not.toBeNull()
    expect((await db.presets.get('pre-lunch'))?.recentEdits).toBe(1)
  })

  test('offers a new default after the third consecutive amount edit', async () => {
    const stored = await db.presets.get('pre-lunch')
    if (!stored) throw new Error('missing preset')
    await upsert('presets', { ...stored, recentEdits: 2 })
    renderHome()

    fireEvent.click(await screen.findByRole('button', { name: 'Log Lunch ₱75.00' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '80' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }))

    expect(await screen.findByText('Make ₱80.00 the default for Lunch?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Make default' }))

    await waitFor(async () => {
      expect(await db.presets.get('pre-lunch')).toMatchObject({ amount: 8000, recentEdits: 0 })
    })
  })

  test('edit icon opens the preset editor and archive hides the preset', async () => {
    renderHome()

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Jeep preset' }))
    expect(screen.getByRole('dialog', { name: 'Edit preset' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Archive preset' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Log Jeep/ })).not.toBeInTheDocument(),
    )
    expect((await db.presets.get('pre-jeep'))?.archived).toBe(true)
    expect(await db.entries.count()).toBe(0)
  })
})
