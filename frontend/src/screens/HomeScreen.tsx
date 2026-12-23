import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { amountHighlight, amountTone } from '../components/amount-tone'
import { BigAmount } from '../components/BigAmount'
import { IconPicker } from '../components/IconPicker'
import { ItemIcon } from '../components/ItemIcon'
import { PinnedJars } from '../components/PinnedJars'
import { PresetGrid } from '../components/PresetGrid'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { UndoBar } from '../components/UndoBar'
import { db } from '../data/db'
import { freeToSpend, jarSaved, liveEntries, spendingBetween, totalBalance } from '../data/ledger'
import { formatPeso, toCentavos } from '../data/money'
import { addEntry, editEntry, toLocalIso, upsert, voidEntry } from '../data/repo'
import type { Account, Category, Entry, Preset } from '../data/types'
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

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

const pillLinkClass = `inline-flex min-h-[44px] items-center rounded-full bg-tile px-4 text-sm font-medium text-fg transition-colors hover:bg-raised active:scale-[0.98] ${focusRing}`

const inputClass = `min-h-[44px] w-full rounded-xl border border-fg/10 bg-canvas px-3 text-base text-fg ${focusRing}`

const primaryButtonClass = `min-h-[44px] rounded-full bg-pink px-6 text-sm font-medium text-canvas transition-colors hover:bg-pink/90 active:scale-[0.98] disabled:opacity-40 ${focusRing}`

const secondaryButtonClass = `min-h-[44px] rounded-full bg-raised px-6 text-sm font-medium text-fg transition-colors hover:bg-fg/10 active:scale-[0.98] ${focusRing}`

const labelClass = 'font-mono text-xs uppercase tracking-[0.08em] text-fg/60'

const statTileClass =
  'space-y-1 rounded-2xl bg-tile p-4 lg:flex lg:flex-col lg:justify-between lg:rounded-[20px] lg:p-6'

// Diagonal stripes are the one geometric accent on Home (chart bars only).
const STRIPES_ON_RAISED =
  'repeating-linear-gradient(135deg, rgb(245 245 247 / 0.14) 0 4px, transparent 4px 8px)'
const STRIPES_ON_PINK =
  'repeating-linear-gradient(135deg, rgb(11 11 12 / 0.25) 0 4px, transparent 4px 8px)'

interface WeekDay {
  key: string
  label: string
  amount: number
  isToday: boolean
}

/** Spending per local day for the 7 days ending today, oldest first. */
function lastSevenDays(now: Date, entries: readonly Entry[]): WeekDay[] {
  const days: WeekDay[] = []
  for (let back = 6; back >= 0; back--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
    const key = toLocalIso(date).slice(0, 10)
    days.push({
      key,
      label: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
      amount: spendingBetween(entries, key, key),
      isToday: back === 0,
    })
  }
  return days
}

interface RecentRow {
  id: string
  name: string
  label: string
  amount: string
}

const TYPE_NAMES: Record<Entry['type'], string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  adjustment: 'Adjustment',
  jar_add: 'Jar deposit',
  jar_withdraw: 'Jar withdrawal',
}

/** Last 5 live entries, newest first, in the Activity row shape. */
function recentRows(
  entries: readonly Entry[],
  categories: readonly Category[],
  accounts: readonly Account[],
): RecentRow[] {
  return liveEntries(entries)
    .slice()
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5)
    .map((entry) => {
      const category = categories.find((item) => item.id === entry.categoryId)
      const account = accounts.find((item) => item.id === entry.accountId)
      const day = new Date(entry.occurredAt)
        .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        .toUpperCase()
      let amount = formatPeso(entry.amount)
      if (entry.type === 'expense' || entry.type === 'jar_withdraw') amount = `-${amount}`
      else if (entry.type === 'income' || entry.type === 'jar_add') amount = `+${amount}`
      else if (entry.type === 'adjustment') {
        const delta = entry.delta ?? 0
        amount = `${delta < 0 ? '-' : '+'}${formatPeso(Math.abs(delta))}`
      }
      return {
        id: entry.id,
        name: entry.type === 'expense' && category ? category.name : TYPE_NAMES[entry.type],
        label: account ? `${day} · ${account.name}` : day,
        amount,
      }
    })
}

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
  const savedInJars = jars
    .filter((jar) => !jar.archived)
    .reduce((sum, jar) => sum + jarSaved(jar, entries), 0)
  const hasPinned = jars.some((jar) => !jar.archived && jar.pinOrder !== null)
  const week = lastSevenDays(now, entries)
  const weekMax = Math.max(1, ...week.map((day) => day.amount))
  const recent = recentRows(entries, categories, accounts)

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
    <section className="space-y-8 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0 xl:grid-cols-[2fr_1fr_1fr_1fr]">
      <div className="lg:col-span-full">
        <ScreenHeader
          title="Home"
          rightSlot={
            <>
              <SettingsGearLink />
              {checkinDue ? null : (
                <Link
                  to="/checkin"
                  data-slot="checkin-card"
                  className={`${pillLinkClass} max-md:hidden`}
                >
                  Check-in
                </Link>
              )}
            </>
          }
        />
      </div>

      {/* From lg the wrappers dissolve (`contents`) so each tile is a grid item; mobile keeps its order. */}
      <div className="max-lg:space-y-4 lg:contents">
        <div className="space-y-4 lg:col-span-3 lg:space-y-3 lg:rounded-[20px] lg:bg-tile lg:p-6 xl:col-span-1">
          <p className={labelClass}>Free to spend</p>
          <div data-testid="free-to-spend">
            <BigAmount
              centavos={free}
              size="xl"
              className="text-[56px]! lg:text-[72px]! xl:text-[56px]!"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:contents">
          <div data-testid="total-balance" className={statTileClass}>
            <span className={`block ${labelClass}`}>Total</span>{' '}
            <span className="block text-xl font-medium tabular-nums text-fg">
              {formatPeso(total)}
            </span>
          </div>
          <div data-testid="spent-today" className={statTileClass}>
            <span className={`block ${labelClass}`}>Spent today</span>{' '}
            <span className="block text-xl font-medium tabular-nums text-fg">
              {formatPeso(spentToday)}
            </span>
          </div>
          <div data-testid="saved-in-jars" className={`max-lg:hidden ${statTileClass}`}>
            <span className={`block ${labelClass}`}>Saved in jars</span>{' '}
            <span className="block text-xl font-medium tabular-nums text-fg">
              {formatPeso(savedInJars)}
            </span>
          </div>
        </div>
      </div>

      <div
        data-testid="week-chart"
        className={`hidden gap-4 rounded-[20px] bg-tile p-6 lg:flex lg:flex-col ${
          hasPinned ? 'lg:col-span-2' : 'lg:col-span-full'
        }`}
      >
        <p className={labelClass}>Last 7 days</p>
        <div className="flex min-h-40 flex-1 gap-3">
          {week.map((day) => (
            <div
              key={day.key}
              role="img"
              aria-label={`${day.label} spent ${formatPeso(day.amount)}`}
              className="flex flex-1 flex-col gap-2"
            >
              {/* The absolute bar lets the chart grow to match the jars tile beside it. */}
              <div className="relative flex-1">
                <div
                  className={`absolute inset-x-0 bottom-0 rounded-t-lg ${day.isToday ? 'bg-pink' : 'bg-raised'}`}
                  style={{
                    height: `${Math.max(4, (day.amount / weekMax) * 100)}%`,
                    backgroundImage: day.isToday ? STRIPES_ON_PINK : STRIPES_ON_RAISED,
                  }}
                />
              </div>
              <span className={`text-center ${labelClass}`}>{day.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        className={
          hasPinned
            ? 'lg:col-span-1 lg:rounded-[20px] lg:bg-tile lg:p-6 xl:col-span-2 lg:[&_h2]:mb-1 lg:[&_li]:bg-raised lg:[&_ul]:grid-cols-1'
            : 'hidden'
        }
      >
        <PinnedJars jars={jars} entries={entries} />
      </div>

      {checkinDue ? (
        <div data-slot="checkin-card" className="lg:col-span-full">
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
        </div>
      ) : null}

      <div
        data-testid="recent-activity"
        className="hidden space-y-3 rounded-[20px] bg-tile p-6 lg:col-span-3 lg:block xl:col-span-2"
      >
        <div className="flex items-center justify-between">
          <p className={labelClass}>Recent activity</p>
          <Link
            to="/activity"
            className={`inline-flex min-h-[44px] items-center font-mono text-xs uppercase tracking-[0.08em] text-fg hover:text-fg/60 ${focusRing}`}
          >
            View all
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-fg/60">No entries yet.</p>
        ) : (
          <ul className="border-t border-fg/10">
            {recent.map((row) => (
              <li
                key={row.id}
                className={`flex h-14 items-center gap-3 border-b border-fg/10 px-3 ${amountHighlight(row.amount)}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base leading-5 font-medium text-fg">
                    {row.name}
                  </span>
                  <span className="block truncate font-mono text-xs uppercase tracking-[0.08em] text-fg/60">
                    {row.label}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-right font-mono text-base tabular-nums ${amountTone(row.amount)}`}
                >
                  {row.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-8 lg:col-span-3 lg:flex lg:flex-col lg:space-y-6 xl:col-span-2">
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
      <p className="flex items-center gap-2 text-sm font-medium text-fg">
        <span>Edit </span>
        <ItemIcon value={log.preset.emoji} className="h-5 w-5 shrink-0" />
        <span className="truncate">{log.preset.name}</span>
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
              {account.name}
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
  const valid = name.trim().length > 0 && amount !== null

  async function save() {
    if (!valid || amount === null) return
    await updatePreset(preset.id, () => ({
      name: name.trim(),
      emoji,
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
      <div className="space-y-3">
        <IconPicker label="Icon" value={emoji} onChange={setEmoji} />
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
          Name, icon and an amount above ₱0 are required.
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
              {account.name}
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
              {category.name}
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
