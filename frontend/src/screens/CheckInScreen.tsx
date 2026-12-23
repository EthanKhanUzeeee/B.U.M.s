import { useState } from 'react'
import { useNavigate } from 'react-router'
import {
  ActivityIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  RepeatIcon,
  SlidersIcon,
} from '../components/Icons'
import { ItemIcon } from '../components/ItemIcon'
import { PresetGrid } from '../components/PresetGrid'
import { ScreenHeader } from '../components/ScreenHeader'
import { db } from '../data/db'
import { accountBalance, liveEntries } from '../data/ledger'
import { formatPeso, toCentavos } from '../data/money'
import { addEntry, toLocalIso, upsert } from '../data/repo'
import { createDefaultSettings } from '../data/seed'
import type { Account, Entry, Preset, Settings } from '../data/types'
import { accountsToCheck, dayRecap, localDate, nextStreak } from '../features/checkin'
import {
  useAccounts,
  useCategories,
  useEntries,
  useJars,
  usePresets,
  useSettingsStatus,
} from '../hooks/useLiveData'

type Step = 1 | 2 | 3

const inputClass =
  'min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-3 text-base text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const primaryButtonClass =
  'min-h-[44px] rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const secondaryButtonClass =
  'min-h-[44px] rounded-full bg-mist px-5 text-sm font-semibold text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const ENTRY_LABELS: Record<Entry['type'], string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  jar_add: 'Added to jar',
  jar_withdraw: 'Taken from jar',
  adjustment: 'Adjustment',
}

function EntryTypeIcon({ type }: { type: Entry['type'] }) {
  const className = 'h-5 w-5 shrink-0'
  if (type === 'expense') return <ArrowUpRightIcon className={className} />
  if (type === 'income') return <ArrowDownLeftIcon className={className} />
  if (type === 'transfer') return <RepeatIcon className={className} />
  if (type === 'adjustment') return <SlidersIcon className={className} />
  if (type === 'jar_add' || type === 'jar_withdraw') {
    return <ItemIcon value="jar" className={className} />
  }
  return <ActivityIcon className={className} />
}

export function CheckInScreen() {
  const navigate = useNavigate()
  const accounts = useAccounts()
  const categories = useCategories()
  const entries = useEntries()
  const jars = useJars()
  const presets = usePresets()
  const { settings } = useSettingsStatus()

  const [step, setStep] = useState<Step>(1)
  // Frozen when step 2 opens, so saving lastCheckedAt does not drop rows mid-step.
  const [toCheck, setToCheck] = useState<Account[]>([])
  const [realAmounts, setRealAmounts] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const today = localDate()

  async function currentSettings(): Promise<Settings> {
    return (await db.settings.get('settings')) ?? settings ?? createDefaultSettings()
  }

  async function handlePresetTap(preset: Preset) {
    await addEntry({
      type: 'expense',
      amount: preset.amount,
      accountId: preset.accountId,
      categoryId: preset.categoryId,
      presetId: preset.id,
      occurredAt: toLocalIso(),
    })
    const stored = await db.presets.get(preset.id)
    if (stored) await upsert('presets', { ...stored, useCount: stored.useCount + 1 })
  }

  function goToBalanceCheck() {
    setToCheck(accountsToCheck(accounts, new Date()))
    setStep(2)
  }

  async function saveBalances() {
    const nextErrors: Record<string, string> = {}
    const parsed: { account: Account; real: number }[] = []
    for (const account of toCheck) {
      const text = (realAmounts[account.id] ?? '').trim()
      // Blank means "not checked tonight"; the account stays due for next time.
      if (text === '') continue
      try {
        parsed.push({ account, real: toCentavos(text) })
      } catch {
        nextErrors[account.id] = 'Enter an amount like 1250 or 1,250.50.'
      }
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    try {
      const ledger = await db.entries.toArray()
      for (const { account, real } of parsed) {
        const delta = real - accountBalance(account, ledger)
        if (delta !== 0) {
          await addEntry({
            type: 'adjustment',
            amount: 0,
            delta,
            accountId: account.id,
            note: 'unlogged',
            occurredAt: toLocalIso(),
          })
        }
        const stored = (await db.accounts.get(account.id)) ?? account
        await upsert('accounts', { ...stored, lastCheckedAt: toLocalIso() })
      }
      setStep(3)
    } finally {
      setSaving(false)
    }
  }

  async function finish() {
    const current = await currentSettings()
    await upsert('settings', {
      ...current,
      lastCheckinDate: today,
      streak: nextStreak(current, today),
    })
    navigate('/')
  }

  async function skipForToday() {
    const current = await currentSettings()
    await upsert('settings', { ...current, lastCheckinDate: today })
    navigate('/')
  }

  const todaysEntries = liveEntries(entries)
    .filter((entry) => entry.occurredAt.slice(0, 10) === today)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const recap = dayRecap(entries, categories, jars, today)
  const streakPreview = settings ? nextStreak(settings, today) : 1

  return (
    <section className="space-y-6">
      <ScreenHeader label={`Evening check-in · Step ${step} of 3`} title="Check-in" />

      <div className="flex gap-2" aria-label="Check-in progress">
        {([1, 2, 3] as const).map((index) => (
          <div
            key={index}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              index <= step ? 'bg-ink' : 'bg-mist'
            }`}
          />
        ))}
      </div>

      {step === 1 ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-2xl font-bold tracking-tight text-ink">Anything missed?</h2>
            {todaysEntries.length === 0 ? (
              <p className="text-sm font-medium text-ink/60">Nothing logged today yet.</p>
            ) : (
              <ul
                aria-label="Today's entries"
                className="divide-y divide-ink/6 rounded-[24px] bg-mist"
              >
                {todaysEntries.map((entry) => {
                  const category = entry.categoryId ? categoryById.get(entry.categoryId) : undefined
                  const amount = entry.type === 'adjustment' ? (entry.delta ?? 0) : entry.amount
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                        {category ? (
                          <ItemIcon value={category.emoji} className="h-5 w-5 shrink-0" />
                        ) : (
                          <EntryTypeIcon type={entry.type} />
                        )}
                        <span className="truncate">
                          {category ? category.name : ENTRY_LABELS[entry.type]}
                        </span>
                      </span>
                      <span className="text-sm font-medium tabular-nums text-ink/70">
                        {formatPeso(amount)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <PresetGrid
            presets={presets}
            categories={categories}
            onTap={(preset) => void handlePresetTap(preset)}
            onEdit={() => navigate('?add=expense')}
            onCustom={() => navigate('?add=expense')}
          />

          <div className="flex justify-end">
            <button type="button" className={primaryButtonClass} onClick={goToBalanceCheck}>
              Next
            </button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <form
          aria-label="Balance check"
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            void saveBalances()
          }}
        >
          <h2 className="text-2xl font-bold tracking-tight text-ink">Balance check</h2>
          {toCheck.length === 0 ? (
            <p className="text-sm font-medium text-ink/60">
              All balances were checked in the last 3 days.
            </p>
          ) : (
            <p className="text-sm font-medium text-ink/60">
              Open each app or wallet and type what it really shows. Leave blank to skip.
            </p>
          )}
          {toCheck.map((account) => (
            <div key={account.id} className="space-y-2 rounded-[24px] bg-mist p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="flex items-center gap-2 text-base font-semibold text-ink">
                  <ItemIcon value={account.emoji} className="h-5 w-5 shrink-0" />
                  {account.name}
                </p>
                <p className="text-xs font-medium tabular-nums text-ink/60">
                  BUMs says {formatPeso(accountBalance(account, entries))}
                </p>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink/60">
                  Real amount in {account.name} (₱)
                </span>
                <input
                  inputMode="decimal"
                  value={realAmounts[account.id] ?? ''}
                  onChange={(event) =>
                    setRealAmounts((prev) => ({ ...prev, [account.id]: event.target.value }))
                  }
                  aria-invalid={errors[account.id] ? true : undefined}
                  className={inputClass}
                />
              </label>
              {errors[account.id] ? (
                <p role="alert" className="text-xs font-medium text-ink">
                  {errors[account.id]}
                </p>
              ) : null}
            </div>
          ))}
          <div className="flex justify-between gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setStep(1)}>
              Back
            </button>
            <button type="submit" className={primaryButtonClass} disabled={saving}>
              Next
            </button>
          </div>
        </form>
      ) : null}

      {step === 3 ? (
        <div className="space-y-5">
          <h2 className="text-2xl font-bold tracking-tight text-ink">Day recap</h2>
          <div className="space-y-4 rounded-[24px] bg-plum p-5 text-white">
            <div>
              <p className="text-sm font-medium text-white/70">Spent today</p>
              <p
                data-testid="recap-total"
                className="text-4xl font-bold tracking-tight tabular-nums"
              >
                {formatPeso(recap.total)}
              </p>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-white/90">
              {recap.biggestCategory ? (
                <>
                  <span>Biggest: </span>
                  <ItemIcon
                    value={recap.biggestCategory.category.emoji}
                    className="h-5 w-5 shrink-0"
                  />
                  <span>{`${recap.biggestCategory.category.name} ${formatPeso(recap.biggestCategory.amount)}`}</span>
                </>
              ) : (
                'No expenses today.'
              )}
            </p>
            {recap.line ? <p className="text-sm font-semibold">{recap.line}</p> : null}
            <p data-testid="recap-streak" className="flex items-center gap-2 text-sm font-semibold">
              <ItemIcon value="flame" className="h-5 w-5 shrink-0" />
              {streakPreview}-day streak
            </p>
          </div>
          <div className="flex justify-between gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setStep(2)}>
              Back
            </button>
            <button type="button" className={primaryButtonClass} onClick={() => void finish()}>
              Finish
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => void skipForToday()}
          className="min-h-[44px] rounded-full px-4 text-sm font-medium text-ink/60 underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Skip for today
        </button>
      </div>
    </section>
  )
}
