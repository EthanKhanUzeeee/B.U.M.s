import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'
import { exportBackup } from '../features/backup'
import { SettingsScreen } from './SettingsScreen'

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsScreen />
    </MemoryRouter>,
  )
}

async function seed() {
  await upsert('settings', { ...createDefaultSettings(), setupDone: true })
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

async function snapshot() {
  const backup = await exportBackup(new Date(0))
  return JSON.stringify(backup.tables)
}

function chooseFile(text: string) {
  const input = screen.getByLabelText('Import a backup file (.json)')
  const file = new File([text], 'backup.json', { type: 'application/json' })
  fireEvent.change(input, { target: { files: [file] } })
}

describe('SettingsScreen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
    await seed()
  })

  afterEach(() => {
    cleanup()
  })

  test('shows the header and every section', async () => {
    renderSettings()
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByText('Make it yours')).toBeInTheDocument()
    for (const name of ['Check-in time', 'Trade-off alerts', 'Categories', 'Presets', 'Backup']) {
      expect(await screen.findByRole('region', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Add reminder to my calendar' })).toBeInTheDocument()
  })

  test('has no Google section and says where data is saved', async () => {
    renderSettings()
    await screen.findByRole('button', { name: /Lunch is a need/ })

    expect(screen.queryByRole('region', { name: /google/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /google|sign in|sync/i })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Backup' })).toHaveTextContent(
      'Data is saved only on this device.',
    )
  })

  test('the Need/Want toggle saves the category kind', async () => {
    renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: /Lunch is a need/ }))
    await waitFor(async () => expect((await db.categories.get('cat-lunch'))?.kind).toBe('want'))
    expect(await screen.findByRole('button', { name: /Lunch is a want/ })).toHaveTextContent('Want')
  })

  test('alert threshold validates and saves in centavos', async () => {
    renderSettings()
    const threshold = await screen.findByLabelText('Alert on wants of at least (₱)')
    fireEvent.change(threshold, { target: { value: 'abc' } })
    expect(screen.getByText('Enter an amount above ₱0.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save alerts' })).toBeDisabled()

    fireEvent.change(threshold, { target: { value: '150.50' } })
    fireEvent.change(screen.getByLabelText('Alerts per day (1–5)'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save alerts' }))
    await waitFor(async () => {
      const settings = await db.settings.get('settings')
      expect(settings?.alertThreshold).toBe(15050)
      expect(settings?.alertsPerDay).toBe(5)
    })
  })

  test('importing malformed JSON shows a message and changes nothing', async () => {
    renderSettings()
    await screen.findByRole('button', { name: /Lunch is a need/ })
    const before = await snapshot()

    chooseFile('{ not json')
    expect(await screen.findByText('This file is not valid JSON.')).toBeInTheDocument()

    chooseFile(JSON.stringify({ app: 'bums', version: 1, tables: { accounts: [] } }))
    expect(await screen.findByText(/missing the categories table/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Confirm import' })).not.toBeInTheDocument()
    expect(await snapshot()).toBe(before)
  })

  test('a valid backup asks to confirm before replacing local data', async () => {
    renderSettings()
    await screen.findByRole('button', { name: /Lunch is a need/ })
    const backup = await exportBackup()
    backup.tables.categories[0] = { ...backup.tables.categories[0], name: 'Baon' }

    chooseFile(JSON.stringify(backup))
    expect(await screen.findByRole('group', { name: 'Confirm import' })).toBeInTheDocument()
    expect((await db.categories.get('cat-lunch'))?.name).toBe('Lunch')

    fireEvent.click(screen.getByRole('button', { name: 'Replace my data' }))
    await waitFor(async () => expect((await db.categories.get('cat-lunch'))?.name).toBe('Baon'))
  })

  test('presets can be edited with validated amounts and archived', async () => {
    renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Lunch' }))
    const amount = screen.getByLabelText('Amount (₱)')
    fireEvent.change(amount, { target: { value: '-5' } })
    expect(screen.getByText('Enter an amount above ₱0.')).toBeInTheDocument()

    fireEvent.change(amount, { target: { value: '80' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save preset' }))
    await waitFor(async () => expect((await db.presets.get('pre-lunch'))?.amount).toBe(8000))

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Lunch' }))
    fireEvent.click(screen.getByRole('button', { name: 'Archive preset' }))
    await waitFor(async () => expect((await db.presets.get('pre-lunch'))?.archived).toBe(true))
  })
})
