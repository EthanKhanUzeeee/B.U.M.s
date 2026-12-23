import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { freeToSpend, jarSaved, totalBalance } from '../data/ledger'
import { addEntry, upsert } from '../data/repo'
import { JarsScreen } from './JarsScreen'

function formatLocalDateOffset(daysFromToday: number): string {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysFromToday)
  const year = target.getFullYear()
  const month = String(target.getMonth() + 1).padStart(2, '0')
  const day = String(target.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

describe('JarsScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  afterEach(() => {
    cleanup()
  })

  test('adding to a jar lowers freeToSpend but not totalBalance, and withdraw validates saved and reason', async () => {
    await upsert('accounts', {
      id: 'acc-cash',
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      openingBalance: 500_000,
      lastCheckedAt: null,
      archived: false,
    })

    await upsert('jars', {
      id: 'jar-trip',
      name: 'Japan Trip',
      emoji: '✈️',
      target: 200_000,
      deadline: null,
      pinOrder: null,
      archived: false,
    })

    render(<JarsScreen />)

    expect(screen.getByText('Saving for')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Jars' })).toBeInTheDocument()
    expect(await screen.findByText('Japan Trip')).toBeInTheDocument()
    expect(screen.getByTestId('jars-summary')).toHaveTextContent(
      'Reserved ₱0.00 · Free to spend ₱5,000.00',
    )

    const card = screen.getByTestId('jar-card-jar-trip')
    expect(card).toHaveClass('bg-pink', 'text-fg')

    // Add ₱1,200 to jar
    fireEvent.click(within(card).getByRole('button', { name: 'Add' }))
    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '1200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to jar' }))

    await waitFor(() => {
      expect(screen.getByTestId('jars-summary')).toHaveTextContent(
        'Reserved ₱1,200.00 · Free to spend ₱3,800.00',
      )
    })

    const [accounts, jars, entries] = await Promise.all([
      db.accounts.toArray(),
      db.jars.toArray(),
      db.entries.toArray(),
    ])
    expect(totalBalance(accounts, entries)).toBe(500_000)
    expect(freeToSpend(accounts, jars, entries)).toBe(380_000)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      type: 'jar_add',
      jarId: 'jar-trip',
      amount: 120_000,
    })

    // Withdraw validation: cannot exceed saved, and requires a reason
    fireEvent.click(within(card).getByRole('button', { name: 'Withdraw' }))
    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '1500' } })
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Booking' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/cannot exceed saved/i)

    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '500' } })
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: '   ' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/reason is required/i)

    // Valid withdraw
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Flight deposit' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(screen.getByTestId('jars-summary')).toHaveTextContent(
        'Reserved ₱700.00 · Free to spend ₱4,300.00',
      )
    })

    const updatedEntries = await db.entries.toArray()
    expect(updatedEntries).toHaveLength(2)
    // Dexie returns rows in random-UUID key order, so look the withdrawal up by type.
    expect(updatedEntries.find((entry) => entry.type === 'jar_withdraw')).toMatchObject({
      type: 'jar_withdraw',
      jarId: 'jar-trip',
      amount: 50_000,
      note: 'Flight deposit',
    })

    // Reaching target shows "Reached" badge
    fireEvent.click(within(card).getByRole('button', { name: 'Add' }))
    fireEvent.change(screen.getByLabelText('Amount (₱)'), { target: { value: '1300' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to jar' }))

    expect(await within(card).findByText('Reached')).toBeInTheDocument()
  })

  test('enforces pin limit of 3 and allows pinning after unpinning one', async () => {
    await Promise.all([
      upsert('jars', {
        id: 'jar-1',
        name: 'Alpha',
        emoji: '🫙',
        target: 100_000,
        deadline: null,
        pinOrder: 1,
        archived: false,
      }),
      upsert('jars', {
        id: 'jar-2',
        name: 'Bravo',
        emoji: '📱',
        target: 100_000,
        deadline: null,
        pinOrder: 2,
        archived: false,
      }),
      upsert('jars', {
        id: 'jar-3',
        name: 'Charlie',
        emoji: '🏠',
        target: 100_000,
        deadline: null,
        pinOrder: 3,
        archived: false,
      }),
      upsert('jars', {
        id: 'jar-4',
        name: 'Delta',
        emoji: '🎁',
        target: 100_000,
        deadline: null,
        pinOrder: null,
        archived: false,
      }),
    ])

    render(<JarsScreen />)

    const fourthCard = await screen.findByTestId('jar-card-jar-4')
    fireEvent.click(within(fourthCard).getByRole('button', { name: 'Pin' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/pin up to 3 jars/i)
    expect((await db.jars.get('jar-4'))?.pinOrder).toBeNull()

    // Unpin jar-1, then pin jar-4
    const firstCard = screen.getByTestId('jar-card-jar-1')
    fireEvent.click(within(firstCard).getByRole('button', { name: 'Pinned' }))

    await waitFor(async () => {
      expect((await db.jars.get('jar-1'))?.pinOrder).toBeNull()
    })

    fireEvent.click(
      within(screen.getByTestId('jar-card-jar-4')).getByRole('button', { name: 'Pin' }),
    )

    await waitFor(async () => {
      expect((await db.jars.get('jar-4'))?.pinOrder).toBe(1)
    })
  })

  test('computes suggested weekly amount rounded up to the peso when deadline is set', async () => {
    const deadline3Weeks = formatLocalDateOffset(21)
    const deadline2Weeks = formatLocalDateOffset(14)

    await upsert('jars', {
      id: 'jar-round-up',
      name: 'Laptop',
      emoji: '💻',
      target: 100_000,
      deadline: deadline3Weeks,
      pinOrder: null,
      archived: false,
    })

    await upsert('jars', {
      id: 'jar-exact',
      name: 'Tuition',
      emoji: '🎓',
      target: 100_000,
      deadline: deadline2Weeks,
      pinOrder: null,
      archived: false,
    })

    await addEntry({
      type: 'jar_add',
      jarId: 'jar-exact',
      amount: 25_000,
    })

    await upsert('jars', {
      id: 'jar-no-deadline',
      name: 'Buffer',
      emoji: '🫙',
      target: 50_000,
      deadline: null,
      pinOrder: null,
      archived: false,
    })

    render(<JarsScreen />)

    const roundUpCard = await screen.findByTestId('jar-card-jar-round-up')
    expect(roundUpCard).toHaveTextContent(`Deadline ${deadline3Weeks}`)
    // (1000 - 0) / 3 = 333.33 -> rounded up to ₱334
    expect(roundUpCard).toHaveTextContent('₱334/week')

    const exactCard = screen.getByTestId('jar-card-jar-exact')
    expect(exactCard).toHaveTextContent(`Deadline ${deadline2Weeks}`)
    // (1000 - 250) / 2 = 375 -> ₱375
    expect(exactCard).toHaveTextContent('₱375/week')

    const noDeadlineCard = screen.getByTestId('jar-card-jar-no-deadline')
    expect(noDeadlineCard).not.toHaveTextContent('/week')
  })

  test('empty state explains jars and opens the jar form', async () => {
    render(<JarsScreen />)

    expect(await screen.findByText(/no jars yet/i)).toBeInTheDocument()
    expect(
      screen.getByText('Jars set money aside for a goal. It stays in your accounts.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add jar' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'New jar' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Jar name')).toBeInTheDocument()
  })

  test('creates, edits, and archives a jar via JarEditor', async () => {
    render(<JarsScreen />)

    expect(await screen.findByText(/no jars yet/i)).toBeInTheDocument()

    // Create new jar
    fireEvent.click(screen.getByRole('button', { name: '+ New jar' }))
    fireEvent.change(screen.getByLabelText('Jar name'), { target: { value: 'Emergency' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Alert' }))
    fireEvent.change(screen.getByLabelText('Target (₱)'), { target: { value: '3000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save jar' }))

    expect(await screen.findByText('Emergency')).toBeInTheDocument()

    const createdJar = (await db.jars.toArray())[0]
    expect(createdJar).toBeDefined()
    expect(jarSaved(createdJar, [])).toBe(0)

    // Edit jar
    const card = screen.getByTestId(`jar-card-${createdJar.id}`)
    fireEvent.click(within(card).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Jar name'), { target: { value: 'Rainy Day' } })
    fireEvent.change(screen.getByLabelText('Target (₱)'), { target: { value: '4000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save jar' }))

    expect(await screen.findByText('Rainy Day')).toBeInTheDocument()
    expect(screen.queryByText('Emergency')).not.toBeInTheDocument()

    // Archive jar
    fireEvent.click(
      within(screen.getByTestId(`jar-card-${createdJar.id}`)).getByRole('button', { name: 'Edit' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Archive jar' }))

    await waitFor(() => {
      expect(screen.queryByTestId(`jar-card-${createdJar.id}`)).not.toBeInTheDocument()
    })
    expect((await db.jars.get(createdJar.id))?.archived).toBe(true)
  })

  async function seedSavingsJar(archived = false) {
    await upsert('accounts', {
      id: 'acc-cash',
      name: 'Cash',
      kind: 'cash',
      emoji: 'cash',
      openingBalance: 500_000,
      lastCheckedAt: null,
      archived: false,
    })
    await upsert('jars', {
      id: 'jar-trip',
      name: 'Japan Trip',
      emoji: 'plane',
      target: 200_000,
      deadline: null,
      pinOrder: archived ? null : 2,
      archived,
    })
    await addEntry({ type: 'jar_add', jarId: 'jar-trip', amount: 120_000 })
  }

  async function openDeleteFromEditor() {
    const card = await screen.findByTestId('jar-card-jar-trip')
    fireEvent.click(within(card).getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete jar' }))
    return screen.getByRole('dialog', { name: 'Delete Japan Trip?' })
  }

  test('jar cards no longer show a "Pinned #" label', async () => {
    await seedSavingsJar()
    render(<JarsScreen />)

    const card = await screen.findByTestId('jar-card-jar-trip')
    expect(card).not.toHaveTextContent('Pinned #')
    expect(within(card).getByRole('button', { name: 'Pinned' })).toBeInTheDocument()
  })

  test('cancelling a delete changes nothing', async () => {
    await seedSavingsJar()
    render(<JarsScreen />)

    const before = await screen.findByTestId('jar-card-jar-trip')
    expect(before).toBeInTheDocument()
    const jarBefore = await db.jars.get('jar-trip')

    const dialog = await openDeleteFromEditor()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('jar-card-jar-trip')).toBeInTheDocument()
    expect(await db.jars.get('jar-trip')).toEqual(jarBefore)
  })

  test('deletes a jar with savings, keeps the money and entries, and undo restores it', async () => {
    await seedSavingsJar()
    render(<JarsScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('jars-summary')).toHaveTextContent('Free to spend ₱3,800.00')
    })
    const entriesBefore = await db.entries.toArray()

    const dialog = await openDeleteFromEditor()
    expect(dialog).toHaveTextContent(
      '₱1,200.00 goes back to Free to spend. It never left your accounts.',
    )
    expect(dialog).toHaveTextContent('Past entries stay in Activity.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete jar' }))

    await waitFor(() => {
      expect(screen.queryByTestId('jar-card-jar-trip')).not.toBeInTheDocument()
      expect(screen.getByTestId('jars-summary')).toHaveTextContent('Free to spend ₱5,000.00')
    })
    expect(screen.queryByRole('button', { name: /show archived/i })).not.toBeInTheDocument()
    expect(await db.jars.get('jar-trip')).toMatchObject({
      deleted: true,
      archived: true,
      pinOrder: null,
    })
    expect(await db.entries.toArray()).toEqual(entriesBefore)
    expect(totalBalance(await db.accounts.toArray(), entriesBefore)).toBe(500_000)

    expect(screen.getByRole('status')).toHaveTextContent('Deleted Japan Trip')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    await waitFor(() => {
      expect(screen.getByTestId('jars-summary')).toHaveTextContent('Free to spend ₱3,800.00')
    })
    expect(screen.getByTestId('jar-card-jar-trip')).toHaveTextContent('₱1,200.00')
    expect(await db.jars.get('jar-trip')).toMatchObject({
      deleted: false,
      archived: false,
      pinOrder: 2,
    })
  })

  test('deletes a jar from the archived list', async () => {
    await seedSavingsJar(true)
    render(<JarsScreen />)

    fireEvent.click(await screen.findByRole('button', { name: 'Show archived (1)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete Japan Trip' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Japan Trip?' })
    expect(dialog).not.toHaveTextContent('goes back to Free to spend')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete jar' }))

    await waitFor(() => {
      expect(screen.queryByText('Japan Trip')).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: /archived/i })).not.toBeInTheDocument()
    expect(await db.jars.get('jar-trip')).toMatchObject({ deleted: true, archived: true })
  })
})
