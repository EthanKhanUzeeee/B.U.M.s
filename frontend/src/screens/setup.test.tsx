import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { SETTINGS_ID, upsert } from '../data/repo'
import { createDefaultSettings, starterCategories } from '../data/seed'
import { RequireSetup, SetupScreen } from './SetupScreen'

describe('SetupScreen and RequireSetup', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
  })

  afterEach(() => {
    cleanup()
  })

  test('RequireSetup redirects to /setup when setupDone is not true and renders children when true', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <RequireSetup>
                <h1>Home Ready</h1>
              </RequireSetup>
            }
          />
          <Route path="/setup" element={<SetupScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Setup' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Home Ready' })).not.toBeInTheDocument()

    cleanup()

    await upsert('settings', { ...createDefaultSettings(), setupDone: true })

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <RequireSetup>
                <h1>Home Ready</h1>
              </RequireSetup>
            }
          />
          <Route path="/setup" element={<SetupScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Home Ready' })).toBeInTheDocument()
  })

  test('setup flow creates accounts, categories, presets, jar, and settings', async () => {
    render(
      <MemoryRouter initialEntries={['/setup']}>
        <Routes>
          <Route path="/setup" element={<SetupScreen />} />
          <Route path="/" element={<h1>Home</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    // Step 1: Cash is prefilled
    const firstAccountName = screen.getByDisplayValue('Cash')
    expect(firstAccountName).toBeInTheDocument()

    const firstBalanceInput = screen.getByLabelText('Opening balance (₱)')
    fireEvent.change(firstBalanceInput, { target: { value: '1500' } })

    fireEvent.click(screen.getByRole('button', { name: /Add another account/i }))
    const nameInputs = screen.getAllByLabelText('Account name')
    const balanceInputs = screen.getAllByLabelText('Opening balance (₱)')
    fireEvent.change(nameInputs[1]!, { target: { value: 'GCash' } })
    fireEvent.change(balanceInputs[1]!, { target: { value: '500.50' } })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    // Step 2: Starter presets shown as toggles with editable amount and default account
    expect(await screen.findByLabelText(/Lunch/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Jeep/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Coffee/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Milk tea/i)).toBeInTheDocument()

    // Toggle off Milk tea, edit Lunch amount, change Coffee account to GCash
    fireEvent.click(screen.getByRole('checkbox', { name: /Milk tea/i }))
    const presetAmountInputs = screen.getAllByLabelText('Amount (₱)')
    fireEvent.change(presetAmountInputs[0]!, {
      target: { value: '85' },
    })

    const accountSelects = screen.getAllByLabelText('Default account')
    const gcashOption = Array.from((accountSelects[2] as HTMLSelectElement).options).find(
      (opt) => opt.textContent === 'GCash',
    )
    expect(gcashOption).toBeDefined()
    fireEvent.change(accountSelects[2]!, { target: { value: gcashOption!.value } })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    // Step 3: Create optional jar and finish
    fireEvent.change(await screen.findByLabelText('Jar name'), { target: { value: 'Laptop' } })
    fireEvent.change(screen.getByLabelText('Target amount (₱)'), { target: { value: '20000' } })

    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()

    const accounts = await db.accounts.toArray()
    expect(accounts).toHaveLength(2)
    expect(accounts.find((a) => a.name === 'Cash')?.openingBalance).toBe(150000)
    expect(accounts.find((a) => a.name === 'GCash')?.openingBalance).toBe(50050)

    const categories = await db.categories.toArray()
    expect(categories).toHaveLength(starterCategories.length)

    const presets = await db.presets.toArray()
    expect(presets).toHaveLength(3)
    expect(presets.find((p) => p.name === 'Lunch')?.amount).toBe(8500)
    const gcashId = accounts.find((a) => a.name === 'GCash')?.id
    expect(presets.find((p) => p.name === 'Coffee')?.accountId).toBe(gcashId)

    const jars = await db.jars.toArray()
    expect(jars).toHaveLength(1)
    expect(jars[0]?.name).toBe('Laptop')
    expect(jars[0]?.target).toBe(2000000)

    const settings = await db.settings.get(SETTINGS_ID)
    expect(settings).toMatchObject({
      id: SETTINGS_ID,
      checkinTime: '20:00',
      alertThreshold: 10000,
      alertsPerDay: 3,
      setupDone: true,
    })
  })

  test('validates invalid inputs inline and allows skipping step 3', async () => {
    render(
      <MemoryRouter initialEntries={['/setup']}>
        <Routes>
          <Route path="/setup" element={<SetupScreen />} />
          <Route path="/" element={<h1>Home</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Opening balance (₱)'), { target: { value: '-25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Opening balance (₱)'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Account name'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/name/i)

    fireEvent.change(screen.getByLabelText('Account name'), { target: { value: 'Cash' } })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }))
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()

    await waitFor(async () => {
      expect(await db.jars.count()).toBe(0)
      expect((await db.settings.get(SETTINGS_ID))?.setupDone).toBe(true)
    })
  })
})
