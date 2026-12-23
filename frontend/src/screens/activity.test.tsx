import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { liveEntries } from '../data/ledger'
import { addEntry, toLocalIso, upsert } from '../data/repo'
import { ActivityScreen } from './ActivityScreen'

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
  await upsert('accounts', {
    id: 'acc-gcash',
    name: 'GCash',
    kind: 'ewallet',
    emoji: '📱',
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
  await upsert('categories', {
    id: 'cat-milktea',
    name: 'Milk tea',
    emoji: '🧋',
    kind: 'want',
    archived: false,
  })

  const now = toLocalIso()
  await addEntry({
    type: 'expense',
    amount: 7550,
    accountId: 'acc-cash',
    categoryId: 'cat-lunch',
    occurredAt: now,
  })
  await addEntry({
    type: 'expense',
    amount: 12000,
    accountId: 'acc-gcash',
    categoryId: 'cat-milktea',
    occurredAt: now,
  })
  await addEntry({
    type: 'transfer',
    amount: 50000,
    fee: 1500,
    accountId: 'acc-gcash',
    toAccountId: 'acc-cash',
    occurredAt: now,
  })
}

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>
}

function renderActivity() {
  return render(
    <MemoryRouter initialEntries={['/activity']}>
      <ActivityScreen />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('ActivityScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  afterEach(() => {
    cleanup()
  })

  test('shows live entries grouped under Today with signed amounts and transfer route', async () => {
    await seed()
    renderActivity()

    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument()
    expect(screen.getByText('Everything')).toBeInTheDocument()

    expect(await screen.findByText('Lunch', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
    expect(screen.getByText('−₱75.50')).toBeInTheDocument()
    expect(screen.getByText('GCash → Cash')).toBeInTheDocument()
    expect(screen.getByText(/fee ₱15\.00/)).toBeInTheDocument()
  })

  test('filter by account shows only that account’s entries', async () => {
    await seed()
    renderActivity()
    await screen.findByText('Lunch', { selector: 'span' })

    const accountRow = screen.getByRole('group', { name: 'Filter by account' })
    await waitFor(() =>
      expect(within(accountRow).getByRole('button', { name: 'Cash' })).toBeTruthy(),
    )
    fireEvent.click(within(accountRow).getByRole('button', { name: 'Cash' }))

    expect(screen.getByText('Lunch', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('GCash → Cash')).toBeInTheDocument()
    expect(screen.queryByText('Milk tea', { selector: 'span' })).not.toBeInTheDocument()

    fireEvent.click(within(accountRow).getByRole('button', { name: 'All' }))
    expect(screen.getByText('Milk tea', { selector: 'span' })).toBeInTheDocument()
  })

  test('filter by type shows only transfers', async () => {
    await seed()
    renderActivity()
    await screen.findByText('Lunch', { selector: 'span' })

    const typeRow = screen.getByRole('group', { name: 'Filter by type' })
    fireEvent.click(within(typeRow).getByRole('button', { name: 'Transfer' }))

    expect(screen.getByText('GCash → Cash')).toBeInTheDocument()
    expect(screen.queryByText('Lunch', { selector: 'span' })).not.toBeInTheDocument()
  })

  test('tapping an entry allows deleting it after confirm', async () => {
    await seed()
    renderActivity()

    fireEvent.click(await screen.findByRole('button', { name: /−₱75\.50/ }))
    const dialog = screen.getByRole('dialog', { name: 'Edit expense' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete entry' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm delete' }))

    await waitFor(() =>
      expect(screen.queryByText('Lunch', { selector: 'span' })).not.toBeInTheDocument(),
    )
    const live = liveEntries(await db.entries.toArray())
    expect(live).toHaveLength(2)
  })

  test('tapping an entry allows editing its amount', async () => {
    await seed()
    renderActivity()

    fireEvent.click(await screen.findByRole('button', { name: /−₱75\.50/ }))
    const dialog = screen.getByRole('dialog', { name: 'Edit expense' })
    fireEvent.change(within(dialog).getByLabelText('Amount'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('−₱90.00')).toBeInTheDocument()
    expect(screen.queryByText('−₱75.50')).not.toBeInTheDocument()
  })

  test('first-use empty state offers logging a transaction', async () => {
    renderActivity()

    expect(await screen.findByText('No transactions yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }))

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/activity?add=expense'),
    )
  })

  test('filters that hide every entry show a clear-filters action', async () => {
    await seed()
    await upsert('accounts', {
      id: 'acc-bank',
      name: 'BPI',
      kind: 'bank',
      emoji: '🏦',
      openingBalance: 0,
      lastCheckedAt: null,
      archived: false,
    })
    renderActivity()
    await screen.findByText('Lunch', { selector: 'span' })

    const accountRow = screen.getByRole('group', { name: 'Filter by account' })
    await waitFor(() =>
      expect(within(accountRow).getByRole('button', { name: 'BPI' })).toBeTruthy(),
    )
    fireEvent.click(within(accountRow).getByRole('button', { name: 'BPI' }))

    expect(screen.queryByText('Lunch', { selector: 'span' })).not.toBeInTheDocument()
    expect(screen.getByText('No matching transactions')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(await screen.findByText('Lunch', { selector: 'span' })).toBeInTheDocument()
    expect(screen.queryByText('No matching transactions')).not.toBeInTheDocument()
  })

  test('a saved legacy emoji row shows a drawn icon, not the emoji', async () => {
    await seed()
    const { container } = renderActivity()
    const name = await screen.findByText('Lunch', { selector: 'span' })
    expect(name.closest('button')?.querySelector('svg[data-icon="lunch"]')).not.toBeNull()
    expect(container).not.toHaveTextContent('🍱')
  })
})
