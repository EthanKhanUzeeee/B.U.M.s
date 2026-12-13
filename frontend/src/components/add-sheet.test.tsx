import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { accountBalance, jarSaved } from '../data/ledger'
import { addEntry, upsert } from '../data/repo'
import { AddSheet } from './AddSheet'

async function seedAccounts() {
  await upsert('accounts', {
    id: 'acc-a-gcash',
    name: 'GCash',
    kind: 'ewallet',
    emoji: '📱',
    openingBalance: 100000,
    lastCheckedAt: null,
    archived: false,
  })
  await upsert('accounts', {
    id: 'acc-b-bpi',
    name: 'BPI',
    kind: 'bank',
    emoji: '🏦',
    openingBalance: 50000,
    lastCheckedAt: null,
    archived: false,
  })
}

function renderSheet(url: string, open = false) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AddSheet open={open} onClose={() => {}} />
    </MemoryRouter>,
  )
}

describe('AddSheet', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  afterEach(() => {
    cleanup()
  })

  test('menu lists every entry type and opens the chosen form in the same sheet', async () => {
    renderSheet('/', true)

    for (const name of ['Expense', 'Transfer', 'Income', 'Jar entry', 'Adjustment']) {
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument()
    }

    fireEvent.click(screen.getByRole('button', { name: /Income/ }))
    expect(screen.getByRole('dialog', { name: 'Income' })).toBeInTheDocument()
    expect(screen.getByLabelText('Amount')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Back to entry types' }))
    expect(screen.getByRole('dialog', { name: 'New entry' })).toBeInTheDocument()
  })

  test('transfer with a fee saves and moves balances correctly', async () => {
    await seedAccounts()
    renderSheet('/?add=transfer')

    expect(screen.getByRole('dialog', { name: 'Transfer' })).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(screen.getByLabelText('To')).getByRole('option', { name: /BPI/, hidden: true }),
      ).toBeTruthy(),
    )

    fireEvent.change(screen.getByLabelText('From'), { target: { value: 'acc-a-gcash' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'acc-b-bpi' } })

    const save = screen.getByRole('button', { name: 'Save transfer' })
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '500' } })
    fireEvent.change(screen.getByLabelText('Fee'), { target: { value: '15' } })
    expect(save).toBeEnabled()

    fireEvent.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const [entries, gcash, bpi] = await Promise.all([
      db.entries.toArray(),
      db.accounts.get('acc-a-gcash'),
      db.accounts.get('acc-b-bpi'),
    ])
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ type: 'transfer', amount: 50000, fee: 1500 })
    expect(accountBalance(gcash!, entries)).toBe(100000 - 50000 - 1500)
    expect(accountBalance(bpi!, entries)).toBe(50000 + 50000)
  })

  test('transfer to the same account is blocked', async () => {
    await seedAccounts()
    renderSheet('/?add=transfer')
    await waitFor(() =>
      expect(
        within(screen.getByLabelText('To')).getByRole('option', { name: /BPI/, hidden: true }),
      ).toBeTruthy(),
    )

    fireEvent.change(screen.getByLabelText('From'), { target: { value: 'acc-b-bpi' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'acc-b-bpi' } })
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '100' } })

    expect(screen.getByRole('button', { name: 'Save transfer' })).toBeDisabled()
  })

  test('jar withdrawal over the saved amount is blocked', async () => {
    await upsert('jars', {
      id: 'jar-trip',
      name: 'Trip',
      emoji: '✈️',
      target: 500000,
      deadline: null,
      pinOrder: null,
      archived: false,
    })
    await addEntry({ type: 'jar_add', jarId: 'jar-trip', amount: 10000 })

    renderSheet('/?add=jar_withdraw')
    await screen.findByText('Saved: ₱100.00')

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '150' } })
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Concert' } })

    expect(screen.getByText(/Cannot exceed saved balance/)).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Withdraw from jar' })
    expect(save).toBeDisabled()
    fireEvent.click(save)

    const entries = await db.entries.toArray()
    expect(entries.filter((e) => e.type === 'jar_withdraw')).toHaveLength(0)
    const jar = await db.jars.get('jar-trip')
    expect(jarSaved(jar!, entries)).toBe(10000)
  })

  test('jar withdrawal requires a reason', async () => {
    await upsert('jars', {
      id: 'jar-trip',
      name: 'Trip',
      emoji: '✈️',
      target: 500000,
      deadline: null,
      pinOrder: null,
      archived: false,
    })
    await addEntry({ type: 'jar_add', jarId: 'jar-trip', amount: 10000 })

    renderSheet('/?add=jar_withdraw')
    await screen.findByText('Saved: ₱100.00')

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '50' } })
    expect(screen.getByRole('button', { name: 'Withdraw from jar' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Concert' } })
    expect(screen.getByRole('button', { name: 'Withdraw from jar' })).toBeEnabled()
  })
})
