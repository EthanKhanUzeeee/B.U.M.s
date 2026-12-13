import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { BigAmount } from '../components/BigAmount'
import { CardStack } from '../components/CardStack'
import { ScreenHeader } from '../components/ScreenHeader'
import { StackCard } from '../components/StackCard'
import { accountBalance, liveEntries } from '../data/ledger'
import { formatPeso } from '../data/money'
import { addEntry, toLocalIso, upsert } from '../data/repo'
import type { Category, Entry } from '../data/types'
import { useAccounts, useCategories, useEntries } from '../hooks/useLiveData'
import { ACCOUNT_KIND_LABELS, formatLastChecked, parsePesoInput } from './accounts-helpers'

function accountEntryImpact(entry: Entry, accountId: string): number {
  switch (entry.type) {
    case 'expense':
      return entry.accountId === accountId ? -entry.amount : 0
    case 'income':
      return entry.accountId === accountId ? entry.amount : 0
    case 'transfer': {
      let net = 0
      if (entry.accountId === accountId) {
        net -= entry.amount + entry.fee
      }
      if (entry.toAccountId === accountId) {
        net += entry.amount
      }
      return net
    }
    case 'adjustment':
      return entry.accountId === accountId ? (entry.delta ?? 0) : 0
    case 'jar_add':
    case 'jar_withdraw':
      return 0
  }
}

function formatSignedPeso(centavos: number): string {
  if (centavos > 0) {
    return `+${formatPeso(centavos)}`
  }
  return formatPeso(centavos)
}

function formatEntryDate(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) {
    return iso.slice(0, 10)
  }
  return parsed.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
  })
}

function entryHeading(
  entry: Entry,
  accountId: string,
  categoriesById: Map<string, Category>,
): { title: string; icon: string; tone: 'need' | 'want' } {
  if (entry.type === 'expense') {
    const category = entry.categoryId ? categoriesById.get(entry.categoryId) : undefined
    return {
      title: category?.name ?? 'Expense',
      icon: category?.emoji ?? '💸',
      tone: category?.kind === 'want' ? 'want' : 'need',
    }
  }
  if (entry.type === 'income') {
    return { title: 'Income', icon: '💰', tone: 'need' }
  }
  if (entry.type === 'transfer') {
    const incoming = entry.toAccountId === accountId && entry.accountId !== accountId
    return {
      title: incoming ? 'Transfer in' : 'Transfer out',
      icon: '🔁',
      tone: 'need',
    }
  }
  if (entry.type === 'adjustment') {
    return { title: 'Balance adjustment', icon: '⚖️', tone: 'need' }
  }
  return { title: 'Entry', icon: '📝', tone: 'need' }
}

export function AccountDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const accounts = useAccounts()
  const entries = useEntries()
  const categories = useCategories()

  const account = accounts.find((item) => item.id === id)

  const [checking, setChecking] = useState(false)
  const [actualText, setActualText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!account) {
    return (
      <section className="space-y-6">
        <ScreenHeader label="Account detail" title="Account" />
        <p className="text-base text-ink/65">
          {accounts.length === 0 ? 'Loading account...' : 'Account not found.'}
        </p>
        <Link
          to="/accounts"
          className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Back to Accounts
        </Link>
      </section>
    )
  }

  const currentBalance = accountBalance(account, entries)
  const categoriesById = new Map(categories.map((category) => [category.id, category]))

  const accountEntries = liveEntries(entries)
    .filter((entry) => entry.accountId === account.id || entry.toAccountId === account.id)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const diff = Date.parse(b.entry.occurredAt) - Date.parse(a.entry.occurredAt)
      if (diff !== 0 && !Number.isNaN(diff)) {
        return diff
      }
      return b.index - a.index
    })
    .map((item) => item.entry)

  const parsedPreview = actualText.trim() ? parsePesoInput(actualText) : null
  const previewDelta =
    parsedPreview && parsedPreview.ok ? parsedPreview.centavos - currentBalance : null

  async function handleCheckBalance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account) return

    const parsed = parsePesoInput(actualText)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }

    const delta = parsed.centavos - currentBalance
    const checkedAt = toLocalIso()

    setSaving(true)
    setError(null)

    try {
      if (delta !== 0) {
        await addEntry({
          type: 'adjustment',
          amount: 0,
          delta,
          accountId: account.id,
          note: 'unlogged',
        })
      }

      await upsert('accounts', {
        ...account,
        lastCheckedAt: checkedAt,
      })

      setStatusMessage(
        delta === 0
          ? 'Balance matches. Marked as checked.'
          : `Adjusted by ${formatSignedPeso(delta)} (unlogged) and marked as checked.`,
      )
      setActualText('')
      setChecking(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/accounts"
          className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          ← Accounts
        </Link>
      </div>

      <ScreenHeader
        label={`${ACCOUNT_KIND_LABELS[account.kind]} · ${formatLastChecked(account.lastCheckedAt)}`}
        title={`${account.emoji} ${account.name}`}
      />

      <div className="space-y-3 rounded-[28px] border border-ink/8 bg-mist p-5">
        <p className="text-sm font-medium text-ink/55">Current balance</p>
        <BigAmount centavos={currentBalance} size="xl" />
        <p className="text-xs text-ink/55">
          Opening balance: {formatPeso(account.openingBalance)}
        </p>

        {!checking ? (
          <button
            type="button"
            onClick={() => {
              setError(null)
              setStatusMessage(null)
              setActualText('')
              setChecking(true)
            }}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Check balance
          </button>
        ) : null}
      </div>

      {statusMessage ? (
        <p
          role="status"
          className="rounded-2xl bg-mist px-4 py-3 text-sm font-medium text-ink"
        >
          {statusMessage}
        </p>
      ) : null}

      {checking ? (
        <form
          onSubmit={handleCheckBalance}
          noValidate
          className="space-y-4 rounded-[28px] border border-ink/10 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight text-ink">Check balance</h2>
            <button
              type="button"
              onClick={() => {
                setChecking(false)
                setError(null)
              }}
              className="min-h-[44px] rounded-full px-3 text-sm font-medium text-ink/60 hover:bg-mist hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Cancel
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="check-balance-input" className="block text-xs font-medium text-ink/65">
              Actual balance in {account.name} (₱)
            </label>
            <input
              id="check-balance-input"
              type="text"
              inputMode="decimal"
              placeholder={(currentBalance / 100).toFixed(2)}
              value={actualText}
              onChange={(event) => setActualText(event.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-ink/15 bg-mist px-4 text-base text-ink tabular-nums placeholder:text-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
          </div>

          {previewDelta !== null ? (
            <p className="text-xs font-medium text-ink/70">
              {previewDelta === 0
                ? 'Matches current balance — no adjustment needed.'
                : `Difference: ${formatSignedPeso(previewDelta)} (logs an "unlogged" adjustment)`}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-2xl bg-blush px-4 py-2.5 text-sm font-medium text-plum"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] w-full rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {saving ? 'Updating...' : 'Save check'}
          </button>
        </form>
      ) : null}

      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold tracking-tight text-ink">Entries</h2>
          <span className="text-xs font-medium text-ink/55">{accountEntries.length} live</span>
        </div>

        {accountEntries.length > 0 ? (
          <CardStack>
            {accountEntries.map((entry) => {
              const impact = accountEntryImpact(entry, account.id)
              const meta = entryHeading(entry, account.id, categoriesById)
              const dateLabel = formatEntryDate(entry.occurredAt)
              const label = entry.note ? `${dateLabel} · ${entry.note}` : dateLabel

              return (
                <StackCard
                  key={entry.id}
                  tone={meta.tone}
                  icon={<span aria-hidden="true">{meta.icon}</span>}
                  label={label}
                  name={meta.title}
                  amount={formatSignedPeso(impact)}
                />
              )
            })}
          </CardStack>
        ) : (
          <div className="rounded-[28px] border border-ink/8 bg-mist p-5 text-sm text-ink/60">
            No entries for this account yet.
          </div>
        )}
      </div>
    </section>
  )
}
