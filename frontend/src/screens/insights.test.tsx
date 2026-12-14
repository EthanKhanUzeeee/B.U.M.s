import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { PresetGrid } from '../components/PresetGrid'
import { db } from '../data/db'
import { liveEntries } from '../data/ledger'
import { addEntry, upsert } from '../data/repo'
import type { Preset } from '../data/types'
import { addDays, localDateKey } from '../features/tradeoff'
import { usePresets, useCategories } from '../hooks/useLiveData'
import { InsightsScreen } from './InsightsScreen'

function thisMonday(): string {
  const now = new Date()
  const weekday = (now.getDay() + 6) % 7
  return addDays(localDateKey(now), -weekday)
}

const at = (day: string) => `${day}T12:00:00+08:00`

async function seed() {
  await upsert('accounts', {
    id: 'acc-cash',
    name: 'Cash',
    kind: 'cash',
    emoji: '💵',
    openingBalance: 500000,
    lastCheckedAt: null,
    archived: false,
  })
  await upsert('accounts', {
    id: 'acc-gcash',
    name: 'GCash',
    kind: 'ewallet',
    emoji: '📱',
    openingBalance: 0,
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
    id: 'cat-tea',
    name: 'Milk tea',
    emoji: '🧋',
    kind: 'want',
    archived: false,
  })
  await upsert('presets', {
    id: 'pre-lunch',
    name: 'Lunch',
    emoji: '🍱',
    categoryId: 'cat-lunch',
    amount: 15000,
    accountId: 'acc-cash',
    useCount: 2,
    recentEdits: 0,
    archived: false,
  })
  await upsert('presets', {
    id: 'pre-tea',
    name: 'Milk tea',
    emoji: '🧋',
    categoryId: 'cat-tea',
    amount: 18000,
    accountId: 'acc-cash',
    useCount: 1,
    recentEdits: 0,
    archived: false,
  })
  await upsert('settings', {
    checkinTime: '20:00',
    alertThreshold: 10000,
    alertsPerDay: 3,
    lastCheckinDate: null,
    streak: 4,
    setupDone: true,
  })
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
  window.localStorage.clear()
  await seed()
})

afterEach(() => {
  cleanup()
})

describe('InsightsScreen', () => {
  test('totals a seeded week with a transfer fee and a regret', async () => {
    const monday = thisMonday()
    await addEntry({
      type: 'expense',
      amount: 7500,
      accountId: 'acc-cash',
      categoryId: 'cat-lunch',
      occurredAt: at(monday),
    })
    await addEntry({
      type: 'expense',
      amount: 18000,
      accountId: 'acc-cash',
      categoryId: 'cat-tea',
      verdict: 'regret',
      occurredAt: at(addDays(monday, 1)),
    })
    await addEntry({
      type: 'transfer',
      amount: 50000,
      fee: 1500,
      accountId: 'acc-cash',
      toAccountId: 'acc-gcash',
      occurredAt: at(addDays(monday, 2)),
    })
    // Last week and voided entries stay out.
    await addEntry({
      type: 'expense',
      amount: 99900,
      accountId: 'acc-cash',
      categoryId: 'cat-tea',
      occurredAt: at(addDays(monday, -1)),
    })
    await addEntry({
      type: 'expense',
      amount: 4400,
      accountId: 'acc-cash',
      categoryId: 'cat-tea',
      voided: true,
      occurredAt: at(monday),
    })

    render(<InsightsScreen />)

    expect(screen.getByText('This week')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('week-total')).toHaveTextContent('₱270.00'))

    // Week summary rows pair a label on the left with its value on the right.
    expect(screen.getByRole('heading', { name: 'Week summary' })).toBeInTheDocument()
    const row = (label: string) =>
      within(screen.getByLabelText('Week summary'))
        .getByText(label)
        .closest('li')?.textContent ?? ''
    expect(row('Wants')).toBe('Wants₱180.00')
    expect(row('Needs')).toBe('Needs₱75.00')
    expect(row('Regretted')).toBe('Regretted₱180.00')
    expect(row('Fees paid')).toBe('Fees paid₱15.00')
    expect(row('Check-in streak')).toBe('Check-in streak4 days')

    // Category cards sorted by amount.
    const names = screen.getAllByText(/^(Milk tea|Lunch)$/).map((node) => node.textContent)
    expect(names).toEqual(['Milk tea', 'Lunch'])

    fireEvent.click(screen.getByRole('button', { name: /^Tue / }))
    expect(screen.getByTestId('day-total')).toHaveTextContent('₱180.00')
    fireEvent.click(screen.getByRole('button', { name: /^Wed / }))
    expect(screen.getByTestId('day-total')).toHaveTextContent('₱15.00')

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    await waitFor(() => expect(screen.getByTestId('week-total')).toHaveTextContent('₱999.00'))
  })

  test('a week without spending shows a placeholder instead of the chart', async () => {
    render(<InsightsScreen />)

    expect(await screen.findByText('No spending recorded this week')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('week-total')).toHaveTextContent('₱0.00'))

    // No chart, no day selection, no duplicate empty copy.
    expect(screen.queryByRole('group', { name: 'Spending by day' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('day-total')).not.toBeInTheDocument()
    expect(screen.queryByText('No spending this week.')).not.toBeInTheDocument()
    expect(screen.queryByText('By category')).not.toBeInTheDocument()

    // The week picker stays available.
    const firstRange = screen.getByTestId('week-range').textContent
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    await waitFor(() =>
      expect(screen.getByTestId('week-range').textContent).not.toBe(firstRange),
    )
    expect(screen.getByText('No spending recorded this week')).toBeInTheDocument()
  })
})

// Mirrors HomeScreen's tap handler so the grid is tested without the Home screen.
function GridHarness() {
  const presets = usePresets()
  const categories = useCategories()
  async function log(preset: Preset) {
    await addEntry({
      type: 'expense',
      amount: preset.amount,
      accountId: preset.accountId,
      categoryId: preset.categoryId,
      presetId: preset.id,
    })
  }
  return (
    <PresetGrid
      presets={presets}
      categories={categories}
      onTap={(preset) => void log(preset)}
      onEdit={() => {}}
      onCustom={() => {}}
    />
  )
}

describe('trade-off card from presets', () => {
  test('a want preset tap above threshold shows the card and saves the verdict', async () => {
    render(<GridHarness />)
    fireEvent.click(await screen.findByRole('button', { name: 'Log Milk tea ₱180.00' }))

    const card = await screen.findByRole('alert', { name: 'Trade-off' })
    expect(card).toHaveTextContent('₱180 milk tea = 2.4 lunches')
    expect(window.localStorage.getItem(`bums.alerts.${localDateKey()}`)).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: 'Regret' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    const live = liveEntries(await db.entries.toArray())
    expect(live).toHaveLength(1)
    expect(live[0].verdict).toBe('regret')
  })

  test('a need preset tap does not show the card', async () => {
    render(<GridHarness />)
    fireEvent.click(await screen.findByRole('button', { name: 'Log Lunch ₱150.00' }))

    await waitFor(async () => expect(await db.entries.count()).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
