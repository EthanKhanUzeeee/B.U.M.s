import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { addEntry, toLocalIso, upsert } from '../data/repo'
import { AccountDetailScreen } from './AccountDetailScreen'
import { AccountsScreen } from './AccountsScreen'

describe('AccountsScreen and AccountDetailScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  afterEach(() => {
    cleanup()
  })

  test('lists active accounts, shows total balance and checked days ago, and adds an account', async () => {
    const threeDaysAgo = toLocalIso(new Date(Date.now() - 3 * 86_400_000 - 60_000))

    await upsert('accounts', {
      id: 'acc-cash',
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      openingBalance: 120050,
      lastCheckedAt: threeDaysAgo,
      archived: false,
    })

    await upsert('accounts', {
      id: 'acc-old',
      name: 'Old Wallet',
      kind: 'ewallet',
      emoji: '📱',
      openingBalance: 99900,
      lastCheckedAt: null,
      archived: true,
    })

    render(
      <MemoryRouter initialEntries={['/accounts']}>
        <Routes>
          <Route path="/accounts" element={<AccountsScreen />} />
          <Route path="/accounts/:id" element={<AccountDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Your money')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Accounts' })).toBeInTheDocument()
    expect(await screen.findByText('Cash')).toBeInTheDocument()
    expect(screen.queryByText('Old Wallet')).not.toBeInTheDocument()
    expect(screen.getByText(/checked 3 days ago/i)).toBeInTheDocument()
    expect(within(screen.getByTestId('accounts-total')).getByText(/1,200/)).toHaveClass('text-ink')

    // Open "+ Add account" form and verify validation
    fireEvent.click(screen.getByRole('button', { name: /\+ Add account/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/name is required/i)

    fireEvent.change(screen.getByLabelText('Account name'), { target: { value: 'BPI' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bank' }))
    fireEvent.change(screen.getByLabelText('Opening balance (₱)'), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Opening balance (₱)'), { target: { value: '3000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }))

    expect(await screen.findByText('BPI')).toBeInTheDocument()
    expect(within(screen.getByTestId('accounts-total')).getByText(/4,200/)).toHaveClass('text-ink')
  })

  test('check-balance mismatch creates one adjustment with the right delta and sets lastCheckedAt', async () => {
    const cash = await upsert('accounts', {
      id: 'acc-cash',
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      openingBalance: 100000,
      lastCheckedAt: null,
      archived: false,
    })

    await addEntry({
      type: 'expense',
      amount: 15000,
      accountId: cash.id,
      note: 'Lunch',
      occurredAt: '2026-12-12T12:00:00+08:00',
    })

    await addEntry({
      type: 'income',
      amount: 5000,
      accountId: cash.id,
      note: 'Refund',
      occurredAt: '2026-12-13T09:00:00+08:00',
    })

    render(
      <MemoryRouter initialEntries={['/accounts']}>
        <Routes>
          <Route path="/accounts" element={<AccountsScreen />} />
          <Route path="/accounts/:id" element={<AccountDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Cash/i }))

    expect(await screen.findByRole('heading', { name: /Cash/i })).toBeInTheDocument()
    // Balance: 1000 - 150 + 50 = 900.00
    expect(screen.getByText(/900/)).toHaveClass('text-ink')

    // Live entries listed newest first (Refund before Lunch)
    const entryNotes = screen.getAllByText(/Refund|Lunch/)
    expect(entryNotes[0]?.textContent).toContain('Refund')
    expect(entryNotes[1]?.textContent).toContain('Lunch')

    // Check balance with mismatch: actual is 825.50 (82550 centavos), delta = -7450
    fireEvent.click(screen.getByRole('button', { name: 'Check balance' }))
    fireEvent.change(screen.getByLabelText(/Actual balance/i), { target: { value: '825.50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save check' }))

    await waitFor(async () => {
      const entries = await db.entries.toArray()
      const adjustments = entries.filter((entry) => entry.type === 'adjustment')
      expect(adjustments).toHaveLength(1)
      expect(adjustments[0]?.delta).toBe(-7450)
      expect(adjustments[0]?.note).toBe('unlogged')
      expect(adjustments[0]?.accountId).toBe(cash.id)

      const updated = await db.accounts.get(cash.id)
      expect(updated?.lastCheckedAt).toBeTruthy()
    })

    expect(await screen.findByText(/825/)).toHaveClass('text-ink')
  })

  test('check-balance match sets lastCheckedAt without adding an adjustment entry', async () => {
    const cash = await upsert('accounts', {
      id: 'acc-cash',
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      openingBalance: 50000,
      lastCheckedAt: null,
      archived: false,
    })

    render(
      <MemoryRouter initialEntries={[`/accounts/${cash.id}`]}>
        <Routes>
          <Route path="/accounts/:id" element={<AccountDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Check balance' }))
    fireEvent.change(screen.getByLabelText(/Actual balance/i), { target: { value: 'invalid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save check' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Actual balance/i), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save check' }))

    await waitFor(async () => {
      const adjustments = (await db.entries.toArray()).filter((e) => e.type === 'adjustment')
      expect(adjustments).toHaveLength(0)

      const updated = await db.accounts.get(cash.id)
      expect(updated?.lastCheckedAt).toBeTruthy()
    })
  })

  const renderDetail = async () => {
    for (const [id, name, openingBalance] of [
      ['acc-cash', 'Cash', 50000],
      ['acc-bank', 'BPI', 100000],
    ] as const) {
      await upsert('accounts', {
        id,
        name,
        kind: 'cash',
        emoji: 'cash',
        openingBalance,
        lastCheckedAt: null,
        archived: false,
      })
    }
    render(
      <MemoryRouter initialEntries={['/accounts/acc-cash']}>
        <Routes>
          <Route path="/accounts" element={<AccountsScreen />} />
          <Route path="/accounts/:id" element={<AccountDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Delete account' }))
    return within(screen.getByRole('dialog', { name: 'Delete Cash?' }))
  }

  test('cancel changes nothing', async () => {
    const dialog = await renderDetail()
    expect(dialog.getByText(/500.*leaves your Total balance/)).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.accounts.get('acc-cash')).toMatchObject({ archived: false })
  })

  test('deletes an account, lowers the total, and undo brings it back', async () => {
    const dialog = await renderDetail()
    fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }))

    expect(await screen.findByText('Deleted Cash')).toBeInTheDocument()
    const total = () => within(screen.getByTestId('accounts-total'))
    expect(await total().findByText(/1,000/)).toBeInTheDocument()
    expect(screen.queryByText('Cash')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Cash')).toBeInTheDocument()
    expect(await total().findByText(/1,500/)).toBeInTheDocument()
  })
})
