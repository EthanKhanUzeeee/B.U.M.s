import { useState, type ReactNode } from 'react'
import { ScreenHeader } from '../components/ScreenHeader'
import { IconPicker } from '../components/IconPicker'
import { ItemIcon } from '../components/ItemIcon'
import { Sheet } from '../components/Sheet'
import { db } from '../data/db'
import { formatPeso, toCentavos } from '../data/money'
import { upsert } from '../data/repo'
import type { Account, Category, CategoryKind, Preset, Settings } from '../data/types'
import {
  backupFileName,
  downloadText,
  exportBackup,
  parseBackup,
  restoreBackup,
  type BackupFile,
} from '../features/backup'
import { buildDailyReminderIcs } from '../features/ics'
import { useAccounts, useCategories, usePresets, useSettingsStatus } from '../hooks/useLiveData'
import { isSyncConfigured } from '../sync/config'
import { signIn, signOut, syncNow } from '../sync/sync-engine'
import { pendingLabel, usePendingCount, useSyncStatus } from '../sync/use-sync'

const inputClass =
  'min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const primaryButtonClass =
  'min-h-[44px] rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const secondaryButtonClass =
  'min-h-[44px] rounded-full bg-mist px-5 text-sm font-semibold text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const labelTextClass = 'text-xs font-medium text-ink/60'

const MIN_ALERTS_PER_DAY = 1
const MAX_ALERTS_PER_DAY = 5

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-[15px] font-medium text-ink/50">{title}</h2>
      {children}
    </section>
  )
}

function FieldError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-xs font-medium text-ink">
      {message}
    </p>
  )
}

function parsePesos(text: string, allowZero: boolean): number | null {
  try {
    const value = toCentavos(text)
    return allowZero || value > 0 ? value : null
  } catch {
    return null
  }
}

// Re-read the stored row so edits never overwrite newer fields with a stale render snapshot.
async function saveSettings(change: Partial<Settings>) {
  const current = await db.settings.get('settings')
  if (!current) return
  await upsert('settings', { ...current, ...change })
}

export function SettingsScreen() {
  const { settings } = useSettingsStatus()
  const accounts = useAccounts()
  const categories = useCategories()
  const presets = usePresets()

  const activeAccounts = accounts.filter((account) => !account.archived)
  const activeCategories = categories.filter((category) => !category.archived)

  return (
    <section className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="lg:col-span-2">
        <ScreenHeader label="Make it yours" title="Settings" />
      </div>

      {/* Two independent columns at lg, so a short section never leaves a hole beside a tall one.
          On phones the wrappers dissolve and backup and sync stay last. */}
      <div className="contents lg:flex lg:flex-col lg:gap-8">
        {settings ? (
          <>
            <CheckinTimeSection settings={settings} />
            <AlertsSection settings={settings} />
          </>
        ) : null}
        <div className="space-y-8 max-lg:order-last">
          <BackupSection />
          <GoogleSyncSection />
        </div>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-8">
        <CategoriesSection categories={activeCategories} />
        <PresetsSection
          presets={presets.filter((preset) => !preset.archived)}
          accounts={activeAccounts}
          categories={activeCategories}
        />
      </div>
    </section>
  )
}

function formatSyncedAt(iso: string | null): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Never'
  return date.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })
}

function GoogleSyncSection() {
  const status = useSyncStatus()
  const pending = usePendingCount()
  const [signingIn, setSigningIn] = useState(false)

  async function signInAgain() {
    setSigningIn(true)
    await signIn()
    setSigningIn(false)
  }

  if (!isSyncConfigured()) {
    return (
      <SettingsSection title="Google sync">
        <div className="space-y-1 rounded-[24px] bg-mist p-4">
          <p className="text-sm font-semibold text-ink">Add VITE_GOOGLE_CLIENT_ID to .env</p>
          <p className="text-sm font-medium text-ink/60">
            Sync is off, so your data stays on this device. Export a backup to be safe.
          </p>
        </div>
      </SettingsSection>
    )
  }

  if (!status.email) {
    return (
      <SettingsSection title="Google sync">
        <div className="space-y-3 rounded-[24px] bg-mist p-4">
          <p className="text-sm font-medium text-ink/60">
            Keep your phone and laptop in step through a “BUMs Data” sheet in your Google Drive.
          </p>
          <button type="button" className={primaryButtonClass} onClick={() => void signIn()}>
            Sign in with Google
          </button>
          {status.message ? <p className="text-xs font-medium text-ink">{status.message}</p> : null}
        </div>
      </SettingsSection>
    )
  }

  const syncing = status.phase === 'syncing'
  return (
    <SettingsSection title="Google sync">
      <div className="space-y-3 rounded-[24px] bg-mist p-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-ink">Signed in as {status.email}</p>
          <p className="text-xs font-medium text-ink/60">
            Last synced: {formatSyncedAt(status.lastSyncedAt)}
          </p>
          <p className="text-xs font-medium text-ink/60">
            {pending > 0 ? pendingLabel(pending) : 'Everything is synced'}
          </p>
        </div>
        {status.phase === 'offline' || !status.online ? (
          <p className="text-xs font-medium text-ink">
            Offline. Changes will sync when you reconnect.
          </p>
        ) : status.message ? (
          <p role="status" className="text-xs font-medium text-ink">
            {status.message}
          </p>
        ) : null}
        {status.skipped > 0 ? (
          <p className="text-xs font-medium text-ink/60">
            {status.skipped} row{status.skipped === 1 ? '' : 's'} in the sheet could not be read and
            were skipped.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {status.phase === 'needs-auth' ? (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={signingIn}
              onClick={() => void signInAgain()}
            >
              {signingIn ? 'Signing in…' : 'Sign in again'}
            </button>
          ) : (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={syncing}
              onClick={() => void syncNow()}
            >
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
          <button type="button" className={secondaryButtonClass} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    </SettingsSection>
  )
}

function CheckinTimeSection({ settings }: { settings: Settings }) {
  const [time, setTime] = useState(settings.checkinTime)

  function addReminder() {
    const appUrl = `${window.location.origin}/checkin`
    downloadText('bums-checkin.ics', buildDailyReminderIcs(time, appUrl), 'text/calendar')
  }

  return (
    <SettingsSection title="Check-in time">
      <div className="space-y-3 rounded-[24px] bg-mist p-4">
        <label className="block space-y-1">
          <span className={labelTextClass}>Remind me every evening at</span>
          <input
            type="time"
            value={time}
            onChange={(event) => {
              setTime(event.target.value)
              if (/^\d{2}:\d{2}$/.test(event.target.value)) {
                void saveSettings({ checkinTime: event.target.value })
              }
            }}
            className={inputClass}
          />
        </label>
        <button type="button" className={secondaryButtonClass} onClick={addReminder}>
          Add reminder to my calendar
        </button>
      </div>
    </SettingsSection>
  )
}

function AlertsSection({ settings }: { settings: Settings }) {
  const [thresholdText, setThresholdText] = useState(String(settings.alertThreshold / 100))
  const [perDayText, setPerDayText] = useState(String(settings.alertsPerDay))
  const [saved, setSaved] = useState(false)

  const threshold = parsePesos(thresholdText, false)
  const perDay = Number(perDayText)
  const perDayValid =
    Number.isInteger(perDay) && perDay >= MIN_ALERTS_PER_DAY && perDay <= MAX_ALERTS_PER_DAY

  return (
    <SettingsSection title="Trade-off alerts">
      <form
        aria-label="Trade-off alerts"
        className="space-y-3 rounded-[24px] bg-mist p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (threshold === null || !perDayValid) return
          void saveSettings({ alertThreshold: threshold, alertsPerDay: perDay }).then(() =>
            setSaved(true),
          )
        }}
      >
        <label className="block space-y-1">
          <span className={labelTextClass}>Alert on wants of at least (₱)</span>
          <input
            inputMode="decimal"
            value={thresholdText}
            onChange={(event) => {
              setThresholdText(event.target.value)
              setSaved(false)
            }}
            className={inputClass}
          />
        </label>
        <FieldError message={threshold === null ? 'Enter an amount above ₱0.' : null} />
        <label className="block space-y-1">
          <span className={labelTextClass}>Alerts per day (1–5)</span>
          <input
            type="number"
            min={MIN_ALERTS_PER_DAY}
            max={MAX_ALERTS_PER_DAY}
            step={1}
            value={perDayText}
            onChange={(event) => {
              setPerDayText(event.target.value)
              setSaved(false)
            }}
            className={inputClass}
          />
        </label>
        <FieldError message={perDayValid ? null : 'Choose a whole number from 1 to 5.'} />
        <div className="flex items-center justify-end gap-3">
          {saved ? <span className="text-xs font-medium text-ink/60">Saved</span> : null}
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={threshold === null || !perDayValid}
          >
            Save alerts
          </button>
        </div>
      </form>
    </SettingsSection>
  )
}

function CategoriesSection({ categories }: { categories: readonly Category[] }) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('spark')
  const [kind, setKind] = useState<CategoryKind>('need')
  const [error, setError] = useState<string | null>(null)

  const sorted = [...categories].sort((a, b) => a.name.localeCompare(b.name))

  async function toggleKind(category: Category) {
    const stored = (await db.categories.get(category.id)) ?? category
    await upsert('categories', { ...stored, kind: stored.kind === 'need' ? 'want' : 'need' })
  }

  async function addCategory() {
    if (!name.trim()) {
      setError('Name and icon are required.')
      return
    }
    setError(null)
    await upsert('categories', { name: name.trim(), emoji, kind, archived: false })
    setName('')
    setEmoji('spark')
    setKind('need')
  }

  return (
    <SettingsSection title="Categories">
      <ul className="space-y-2">
        {sorted.map((category) => {
          const isWant = category.kind === 'want'
          return (
            <li
              key={category.id}
              className={`flex items-center justify-between gap-3 rounded-[20px] p-3 pl-4 ${
                isWant ? 'bg-blush' : 'bg-mist'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                <ItemIcon value={category.emoji} className="h-5 w-5 shrink-0" />
                <span className="truncate">{category.name}</span>
              </span>
              <button
                type="button"
                aria-label={`${category.name} is a ${isWant ? 'want' : 'need'}. Switch to ${isWant ? 'need' : 'want'}`}
                onClick={() => void toggleKind(category)}
                className={`min-h-[44px] min-w-[72px] rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isWant
                    ? 'bg-white text-ink ring-1 ring-pink/30 hover:bg-mist'
                    : 'bg-white text-ink hover:bg-blush'
                }`}
              >
                {isWant ? 'Want' : 'Need'}
              </button>
            </li>
          )
        })}
      </ul>
      <form
        aria-label="Add category"
        className="space-y-3 rounded-[24px] border border-dashed border-ink/20 p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void addCategory()
        }}
      >
        <div className="space-y-3">
          <IconPicker label="Icon" value={emoji} onChange={setEmoji} />
          <label className="block space-y-1">
            <span className={labelTextClass}>Category name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className={labelTextClass}>Type</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as CategoryKind)}
            className={inputClass}
          >
            <option value="need">Need</option>
            <option value="want">Want</option>
          </select>
        </label>
        <FieldError message={error} />
        <div className="flex justify-end">
          <button type="submit" className={primaryButtonClass}>
            Add category
          </button>
        </div>
      </form>
    </SettingsSection>
  )
}

interface PresetsSectionProps {
  presets: readonly Preset[]
  accounts: readonly Account[]
  categories: readonly Category[]
}

function PresetsSection({ presets, accounts, categories }: PresetsSectionProps) {
  // null = closed, 'new' = adding, otherwise the preset being edited.
  const [editing, setEditing] = useState<Preset | 'new' | null>(null)
  const sorted = [...presets].sort(
    (a, b) => b.useCount - a.useCount || a.name.localeCompare(b.name),
  )

  return (
    <SettingsSection title="Presets">
      <ul className="space-y-2">
        {sorted.map((preset) => (
          <li
            key={preset.id}
            className="flex items-center justify-between gap-3 rounded-[20px] bg-mist p-3 pl-4"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ItemIcon value={preset.emoji} className="h-5 w-5 shrink-0" />
                <span className="truncate">{preset.name}</span>
              </span>
              <span className="block text-xs font-medium tabular-nums text-ink/60">
                {formatPeso(preset.amount)}
              </span>
            </span>
            <button
              type="button"
              aria-label={`Edit ${preset.name}`}
              onClick={() => setEditing(preset)}
              className="min-h-[44px] rounded-full bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={secondaryButtonClass}
        onClick={() => setEditing('new')}
        disabled={accounts.length === 0 || categories.length === 0}
      >
        Add preset
      </button>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New preset' : 'Edit preset'}
      >
        {editing !== null ? (
          <PresetForm
            key={editing === 'new' ? 'new' : editing.id}
            preset={editing === 'new' ? null : editing}
            accounts={accounts}
            categories={categories}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
    </SettingsSection>
  )
}

interface PresetFormProps {
  preset: Preset | null
  accounts: readonly Account[]
  categories: readonly Category[]
  onDone: () => void
}

function PresetForm({ preset, accounts, categories, onDone }: PresetFormProps) {
  const [name, setName] = useState(preset?.name ?? '')
  const [emoji, setEmoji] = useState(preset?.emoji ?? 'spark')
  const [amountText, setAmountText] = useState(preset ? String(preset.amount / 100) : '')
  const [accountId, setAccountId] = useState(preset?.accountId ?? accounts[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(preset?.categoryId ?? categories[0]?.id ?? '')
  const [touched, setTouched] = useState(false)

  const amount = parsePesos(amountText, false)
  const nameError = name.trim() ? null : 'Name and icon are required.'
  const amountError = amount === null ? 'Enter an amount above ₱0.' : null
  const valid = !nameError && !amountError && accountId !== '' && categoryId !== ''

  async function save() {
    setTouched(true)
    if (!valid || amount === null) return
    const fields = { name: name.trim(), emoji, amount, accountId, categoryId }
    if (preset) {
      const stored = (await db.presets.get(preset.id)) ?? preset
      await upsert('presets', {
        ...stored,
        ...fields,
        // A new default restarts the consecutive-edit count.
        recentEdits: amount === stored.amount ? stored.recentEdits : 0,
      })
    } else {
      await upsert('presets', { ...fields, useCount: 0, recentEdits: 0, archived: false })
    }
    onDone()
  }

  async function archive() {
    if (!preset) return
    const stored = (await db.presets.get(preset.id)) ?? preset
    await upsert('presets', { ...stored, archived: true })
    onDone()
  }

  return (
    <form
      aria-label={preset ? `Edit ${preset.name} preset` : 'New preset'}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="space-y-3">
        <IconPicker label="Icon" value={emoji} onChange={setEmoji} />
        <label className="block space-y-1">
          <span className={labelTextClass}>Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      <FieldError message={touched ? nameError : null} />
      <label className="block space-y-1">
        <span className={labelTextClass}>Amount (₱)</span>
        <input
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          className={inputClass}
        />
      </label>
      <FieldError message={touched || amountText !== '' ? amountError : null} />
      <label className="block space-y-1">
        <span className={labelTextClass}>Account</span>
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
        <span className={labelTextClass}>Category</span>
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
        {preset ? (
          <button type="button" className={secondaryButtonClass} onClick={() => void archive()}>
            Archive preset
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className={primaryButtonClass}>
          Save preset
        </button>
      </div>
    </form>
  )
}

function BackupSection() {
  const [importError, setImportError] = useState<string | null>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function handleExport() {
    const now = new Date()
    const backup = await exportBackup(now)
    downloadText(backupFileName(now), JSON.stringify(backup, null, 2), 'application/json')
    setMessage('Backup downloaded.')
  }

  async function handleFile(file: File | undefined) {
    setMessage(null)
    setPending(null)
    if (!file) return
    const result = parseBackup(await file.text())
    if (!result.ok) {
      setImportError(result.error)
      return
    }
    setImportError(null)
    setPending(result.backup)
  }

  async function confirmImport() {
    if (!pending) return
    try {
      await restoreBackup(pending)
      setMessage('Backup restored.')
    } catch {
      setImportError('Restore failed. Your data was not changed.')
    } finally {
      setPending(null)
    }
  }

  return (
    <SettingsSection title="Backup">
      <div className="space-y-3 rounded-[24px] bg-mist p-4">
        <button type="button" className={primaryButtonClass} onClick={() => void handleExport()}>
          Export backup
        </button>
        <label className="block space-y-1">
          <span className={labelTextClass}>Import a backup file (.json)</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              void handleFile(event.target.files?.[0])
              // Allow picking the same file again after cancelling.
              event.target.value = ''
            }}
            className="block w-full text-sm text-ink file:mr-3 file:min-h-[44px] file:rounded-full file:border-0 file:bg-white file:px-4 file:text-sm file:font-semibold file:text-ink"
          />
        </label>
        <FieldError message={importError} />
        {pending ? (
          <div
            role="group"
            aria-label="Confirm import"
            className="space-y-3 rounded-[20px] bg-white p-4"
          >
            <p className="text-sm font-semibold text-ink">
              Replace all data on this phone with this backup ({pending.tables.entries.length}{' '}
              entries, {pending.tables.accounts.length} accounts)? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => setPending(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={primaryButtonClass}
                onClick={() => void confirmImport()}
              >
                Replace my data
              </button>
            </div>
          </div>
        ) : null}
        {message ? <p className="text-xs font-medium text-ink/60">{message}</p> : null}
      </div>
    </SettingsSection>
  )
}
