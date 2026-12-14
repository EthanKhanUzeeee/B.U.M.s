import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { BigAmount } from '../components/BigAmount'
import { PinnedJars } from '../components/PinnedJars'
import { PresetGrid } from '../components/PresetGrid'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { UndoBar } from '../components/UndoBar'
import { db } from '../data/db'
import { freeToSpend, spendingBetween, totalBalance } from '../data/ledger'
import { formatPeso, toCentavos } from '../data/money'
import { addEntry, editEntry, toLocalIso, upsert, voidEntry } from '../data/repo'
import type { Account, Category, Preset } from '../data/types'
import { isCheckinDue } from '../features/checkin'
import {
  useAccounts,
  useCategories,
  useEntries,
  useJars,
  usePresets,
  useSettingsStatus,
} from '../hooks/useLiveData'

/** How often Home re-checks whether the evening check-in is due. */
const CLOCK_TICK_MS = 60_000

/** Current time, refreshed every minute so time-based cards appear without a reload. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** Consecutive amount edits on one preset before offering to change its default. */
const EDITS_BEFORE_DEFAULT_OFFER = 3

interface LastLog {
  entryId: string
  preset: Preset
  amount: number
  accountId: string
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

const pillLinkClass = `inline-flex min-h-[44px] items-center rounded-full bg-tile px-4 text-sm font-medium text-fg transition-colors hover:bg-raised active:scale-[0.98] ${focusRing}`

const inputClass = `min-h-[44px] w-full rounded-xl border border-fg/10 bg-canvas px-3 text-base text-fg ${focusRing}`

const primaryButtonClass = `min-h-[44px] rounded-full bg-pink px-6 text-sm font-medium text-canvas transition-colors hover:bg-pink/90 active:scale-[0.98] disabled:opacity-40 ${focusRing}`

const secondaryButtonClass = `min-h-[44px] rounded-full bg-raised px-6 text-sm font-medium text-fg transition-colors hover:bg-fg/10 active:scale-[0.98] ${focusRing}`

const labelClass = 'font-mono text-xs uppercase tracking-[0.08em] text-fg/60'

function parseAmount(text: string): number | null {
  try {
    const value = toCentavos(text)
    return value > 0 ? value : null
  } catch {
    return null
  }
}

// Read the stored row first so counters never build on a stale render snapshot.
async function updatePreset(id: string, change: (preset: Preset) => Partial<Preset>) {
  const current = await db.presets.get(id)
  if (!current) return
  await upsert('presets', { ...current, ...change(current) })
}

export function HomeScreen() {
  const navigate = useNavigate()
  const accounts = useAccounts()
  const categories = useCategories()
  const entries = useEntries()
  const jars = useJars()
  const presets = usePresets()
  const { settings } = useSettingsStatus()
  const now = useMinuteClock()

  const [lastLog, setLastLog] = useState<LastLog | null>(null)
  const [undoOpen, setUndoOpen] = useState(false)
  const [editingLog, setEditingLog] = useState(false)
  const [defaultOffer, setDefaultOffer] = useState<{ preset: Preset; amount: number } | null>(null)
  const [presetEditing, setPresetEditing] = useState<Preset | null>(null)

  const today = toLocalIso().slice(0, 10)
  const free = freeToSpend(accounts, jars, entries)
  const total = totalBalance(accounts, entries)
  const spentToday = spendingBetween(entries, today, today)
  const activeAccounts = accounts.filter((account) => !account.archived)
  const checkinDue = isCheckinDue(now, settings)

  async function handlePresetTap(preset: Preset) {
    const entry = await addEntry({
      type: 'expense',
      amount: preset.amount,
      accountId: preset.accountId,
      categoryId: preset.categoryId,
      presetId: preset.id,
      occurredAt: toLocalIso(),
    })
    await updatePreset(preset.id, (current) => ({ useCount: current.useCount + 1 }))
    setLastLog({ entryId: entry.id, preset, amount: preset.amount, accountId: preset.accountId })
    setEditingLog(false)
    setDefaultOffer(null)
    setUndoOpen(true)
  }

  const handleUndo = useCallback(async () => {
    if (!lastLog) return
    setUndoOpen(false)
    await voidEntry(lastLog.entryId)
    // An undone tap should not push the preset up the grid.
    await updatePreset(lastLog.preset.id, (current) => ({
      useCount: Math.max(0, current.useCount - 1),
    }))
    setLastLog(null)
  }, [lastLog])

  const handleUndoDismiss = useCallback(() => {
    setUndoOpen(false)
    if (!lastLog || editingLog) return
    // Logged at the default amount, so the run of consecutive edits is broken.
    void updatePreset(lastLog.preset.id, (current) =>
      current.recentEdits === 0 ? {} : { recentEdits: 0 },
    )
  }, [lastLog, editingLog])

  const handleUndoEdit = useCallback(() => {
    setUndoOpen(false)
    setEditingLog(true)
  }, [])

  async function handleSaveLogEdit(amount: number, accountId: string) {
    if (!lastLog) return
    const replacement = await editEntry(lastLog.entryId, { amount, accountId })
    setLastLog({ ...lastLog, entryId: replacement.id, amount, accountId })
    setEditingLog(false)

    const presetId = lastLog.preset.id
    const stored = await db.presets.get(presetId)
    if (!stored) return
    if (amount === stored.amount) {
      await upsert('presets', { ...stored, recentEdits: 0 })
      return
    }
    const recentEdits = stored.recentEdits + 1
    await upsert('presets', { ...stored, recentEdits })
    if (recentEdits >= EDITS_BEFORE_DEFAULT_OFFER) {
      setDefaultOffer({ preset: stored, amount })
    }
  }

  async function handleDefaultOffer(accept: boolean) {
    if (!defaultOffer) return
    const { preset, amount } = defaultOffer
    setDefaultOffer(null)
    await updatePreset(preset.id, () => (accept ? { amount, recentEdits: 0 } : { recentEdits: 0 }))
  }

  return (
    <section className="space-y-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <div className="lg:col-span-2">
        <ScreenHeader title="Home" rightSlot={<SettingsGearLink />} />
      </div>

      {/* Desktop: left column = balance, check-in, pinned jars. Mobile keeps today's order. */}
      <div className="space-y-4 lg:col-start-1 lg:row-start-2 lg:space-y-4">
        <p className={labelClass}>Free to spend</p>
        <div data-testid="free-to-spend">
          <BigAmount centavos={free} size="xl" className="text-[56px]! lg:text-[72px]!" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div data-testid="total-balance" className="space-y-1 rounded-2xl bg-tile p-4">
            <span className={`block ${labelClass}`}>Total</span>{' '}
            <span className="block text-xl font-medium tabular-nums text-fg">
              {formatPeso(total)}
            </span>
          </div>
          <div data-testid="spent-today" className="space-y-1 rounded-2xl bg-tile p-4">
            <span className={`block ${labelClass}`}>Spent today</span>{' '}
            <span className="block text-xl font-medium tabular-nums text-fg">
              {formatPeso(spentToday)}
            </span>
          </div>
        </div>
      </div>

      <div className="lg:col-start-1 lg:row-start-4">
        <PinnedJars jars={jars} entries={entries} />
      </div>

      <div
        data-slot="checkin-card"
        className={
          checkinDue
            ? 'lg:col-start-1 lg:row-start-3'
            : 'hidden lg:col-start-1 lg:row-start-3 md:block'
        }
      >
        {checkinDue ? (
          <div className="flex items-center justify-between gap-4 rounded-[20px] bg-tile p-4">
            <div>
              <p className="text-base font-medium">Evening check-in · 60 seconds</p>
              <p className="text-sm text-fg/60">Catch what you missed and close the day.</p>
            </div>
            <Link
              to="/checkin"
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-pink px-6 text-sm font-medium text-canvas transition-colors hover:bg-pink/90 active:scale-[0.98] ${focusRing}`}
            >
              Start
            </Link>
          </div>
        ) : (
          <Link
            to="/checkin"
            className={pillLinkClass}
          >
            Check-in
          </Link>
        )}
      </div>

      <div className="space-y-8 lg:col-start-2 lg:row-span-3 lg:row-start-2 lg:space-y-6">
        {editingLog && lastLog ? (
          <LogEditor
            key={lastLog.entryId}
            log={lastLog}
            accounts={activeAccounts}
            onCancel={() => setEditingLog(false)}
            onSave={handleSaveLogEdit}
          />
        ) : null}

        {defaultOffer ? (
          <div
            role="group"
            aria-label="Update preset default"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-raised p-4"
          >
            <p className="text-sm font-medium text-fg">
              Make {formatPeso(defaultOffer.amount)} the default for {defaultOffer.preset.name}?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => void handleDefaultOffer(false)}
              >
                Not now
              </button>
              <button
                type="button"
                className={primaryButtonClass}
                onClick={() => void handleDefaultOffer(true)}
              >
                Make default
              </button>
            </div>
          </div>
        ) : null}

        <PresetGrid
          presets={presets}
          categories={categories}
          onTap={(preset) => void handlePresetTap(preset)}
          onEdit={setPresetEditing}
          onCustom={() => navigate('?add=expense')}
        />
      </div>

      {/* The sidebar carries Accounts/Check-in/Settings from md, so the pills stop there. */}
      <nav aria-label="More" className="flex flex-wrap gap-2 md:hidden">
        <Link to="/accounts" className={pillLinkClass}>
          Accounts
        </Link>
        <Link to="/checkin" className={pillLinkClass}>
          Check-in
        </Link>
        <Link to="/settings" className={pillLinkClass}>
          Settings
        </Link>
      </nav>

      <UndoBar
        open={undoOpen && lastLog !== null}
        message={lastLog ? `Logged ${lastLog.preset.name} ${formatPeso(lastLog.amount)}` : ''}
        onUndo={() => void handleUndo()}
        onEdit={handleUndoEdit}
        onDismiss={handleUndoDismiss}
      />

      <Sheet
        open={presetEditing !== null}
        onClose={() => setPresetEditing(null)}
        title="Edit preset"
      >
        {presetEditing ? (
          <PresetEditor
            key={presetEditing.id}
            preset={presetEditing}
            accounts={activeAccounts}
            categories={categories.filter((category) => !category.archived)}
            onDone={() => setPresetEditing(null)}
          />
        ) : null}
      </Sheet>
    </section>
  )
}

function SettingsGearLink() {
  return (
    <Link
      to="/settings"
      aria-label="Open settings"
      className={`flex h-11 w-11 items-center justify-center rounded-full bg-tile text-fg transition-colors hover:bg-raised active:scale-[0.98] ${focusRing} md:hidden`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </svg>
    </Link>
  )
}

interface LogEditorProps {
  log: LastLog
  accounts: readonly Account[]
  onCancel: () => void
  onSave: (amount: number, accountId: string) => Promise<void>
}

function LogEditor({ log, accounts, onCancel, onSave }: LogEditorProps) {
  const [amountText, setAmountText] = useState(String(log.amount / 100))
  const [accountId, setAccountId] = useState(log.accountId)
  const amount = parseAmount(amountText)

  return (
    <form
      aria-label={`Edit ${log.preset.name} entry`}
      className="space-y-3 rounded-[20px] bg-tile p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (amount !== null) void onSave(amount, accountId)
      }}
    >
      <p className="text-sm font-medium text-fg">
        Edit {log.preset.emoji} {log.preset.name}
      </p>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-fg/60">Amount (₱)</span>
        <input
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          className={inputClass}
        />
      </label>
      {amount === null ? (
        <p role="alert" className="text-xs font-medium text-fg">
          Enter an amount above ₱0.
        </p>
      ) : null}
      <label className="block space-y-1">
        <span className="text-xs font-medium text-fg/60">Account</span>
        <select
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          className={inputClass}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.emoji} {account.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButtonClass} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={primaryButtonClass} disabled={amount === null}>
          Save entry
        </button>
      </div>
    </form>
  )
}

interface PresetEditorProps {
  preset: Preset
  accounts: readonly Account[]
  categories: readonly Category[]
  onDone: () => void
}

function PresetEditor({ preset, accounts, categories, onDone }: PresetEditorProps) {
  const [name, setName] = useState(preset.name)
  const [emoji, setEmoji] = useState(preset.emoji)
  const [amountText, setAmountText] = useState(String(preset.amount / 100))
  const [accountId, setAccountId] = useState(preset.accountId)
  const [categoryId, setCategoryId] = useState(preset.categoryId)
  const amount = parseAmount(amountText)
  const valid = name.trim().length > 0 && emoji.trim().length > 0 && amount !== null

  async function save() {
    if (!valid || amount === null) return
    await updatePreset(preset.id, () => ({
      name: name.trim(),
      emoji: emoji.trim(),
      amount,
      accountId,
      categoryId,
      // A new default restarts the consecutive-edit count.
      recentEdits: amount === preset.amount ? preset.recentEdits : 0,
    }))
    onDone()
  }

  async function archive() {
    await updatePreset(preset.id, () => ({ archived: true }))
    onDone()
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="grid grid-cols-[5rem_1fr] gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-fg/60">Emoji</span>
          <input
            value={emoji}
            onChange={(event) => setEmoji(event.target.value)}
            className={`${inputClass} text-center`}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-fg/60">Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-fg/60">Amount (₱)</span>
        <input
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          className={inputClass}
        />
      </label>
      {!valid ? (
        <p role="alert" className="text-xs font-medium text-fg">
          Name, emoji and an amount above ₱0 are required.
        </p>
      ) : null}
      <label className="block space-y-1">
        <span className="text-xs font-medium text-fg/60">Account</span>
        <select
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          className={inputClass}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.emoji} {account.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-fg/60">Category</span>
        <select
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className={inputClass}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.emoji} {category.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap justify-between gap-2 pt-2">
        <button type="button" className={secondaryButtonClass} onClick={() => void archive()}>
          Archive preset
        </button>
        <button type="submit" className={primaryButtonClass} disabled={!valid}>
          Save preset
        </button>
      </div>
    </form>
  )
}
