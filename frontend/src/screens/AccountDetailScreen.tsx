import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { amountHighlight, amountTone } from '../components/amount-tone'
import { BigAmount } from '../components/BigAmount'
import { CardStack } from '../components/CardStack'
import {
  ActivityIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  RepeatIcon,
  SlidersIcon,
} from '../components/Icons'
import { ItemIcon } from '../components/ItemIcon'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { StackCard } from '../components/StackCard'
import { accountBalance, freeToSpend, liveEntries } from '../data/ledger'
import { formatPeso } from '../data/money'
import {
  addEntry,
  deleteAccount,
  toLocalIso,
  upsert,
  type DeletedAccountSnapshot,
} from '../data/repo'
import type { Account, Category, Entry, Preset } from '../data/types'
import { useAccounts, useCategories, useEntries, useJars, usePresets } from '../hooks/useLiveData'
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
): { title: string; icon: ReactNode; tone: 'need' | 'want' } {
  if (entry.type === 'expense') {
    const category = entry.categoryId ? categoriesById.get(entry.categoryId) : undefined
    return {
      title: category?.name ?? 'Expense',
      icon: category ? (
        <ItemIcon value={category.emoji} />
      ) : (
        <ArrowUpRightIcon className="h-5 w-5 shrink-0" />
      ),
      tone: category?.kind === 'want' ? 'want' : 'need',
    }
  }
  if (entry.type === 'income') {
    return {
      title: 'Income',
      icon: <ArrowDownLeftIcon className="h-5 w-5 shrink-0" />,
      tone: 'need',
    }
  }
  if (entry.type === 'transfer') {
    const incoming = entry.toAccountId === accountId && entry.accountId !== accountId
    return {
      title: incoming ? 'Transfer in' : 'Transfer out',
      icon: <RepeatIcon className="h-5 w-5 shrink-0" />,
      tone: 'need',
    }
  }
  if (entry.type === 'adjustment') {
    return {
      title: 'Balance adjustment',
      icon: <SlidersIcon className="h-5 w-5 shrink-0" />,
      tone: 'need',
    }
  }
  return { title: 'Entry', icon: <ActivityIcon className="h-5 w-5 shrink-0" />, tone: 'need' }
}

interface DeleteAccountFormProps {
  account: Account
  balance: number
  freeAfter: number
  others: Account[]
  presets: Preset[]
  onClose: () => void
  onDeleted: (snapshot: DeletedAccountSnapshot) => void
}

function DeleteAccountForm({
  account,
  balance,
  freeAfter,
  others,
  presets,
  onClose,
  onDeleted,
}: DeleteAccountFormProps) {
  const [choice, setChoice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const moveTo = choice ?? others[0]?.id ?? null

  async function handleDelete() {
    if (saving) return
    setError(null)
    setSaving(true)
    try {
      onDeleted(await deleteAccount(account.id, moveTo))
    } catch {
      setError('Could not delete the account. Try again.')
    } finally {
      setSaving(false)
    }
  }

  if (!account.archived && others.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-fg">This is your only account. Add another one first.</p>
        {/* The sheet's own X is already named "Close". */}
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] w-full rounded-[12px] bg-raised px-4 text-sm text-fg transition duration-150 hover:bg-fg/10 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Close
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-sm text-fg">
        {!account.archived && balance !== 0 ? (
          <p>
            {formatPeso(balance)} leaves your Total balance. To keep it, transfer it to another
            account first.
          </p>
        ) : null}
        {freeAfter < 0 ? <p>Your jars will hold more than the money you have left.</p> : null}
        <p>Past entries stay in Activity.</p>
      </div>

      {presets.length > 0 ? (
        <label className="block space-y-2 text-sm text-fg">
          <span className="block">
            Move {presets.length} one-tap {presets.length === 1 ? 'button' : 'buttons'} to
          </span>
          <select
            value={moveTo ?? ''}
            onChange={(event) => setChoice(event.target.value)}
            className="min-h-[44px] w-full rounded-[12px] border border-fg/10 bg-raised px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          >
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-fg">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-bad" />
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-raised px-4 text-sm text-fg transition duration-150 hover:bg-fg/10 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-bad px-4 text-sm text-canvas transition duration-150 hover:opacity-90 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Delete account
        </button>
      </div>
    </div>
  )
}

export function AccountDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const accounts = useAccounts()
  const entries = useEntries()
  const categories = useCategories()
  const jars = useJars()
  const presets = usePresets()
  const navigate = useNavigate()

  const account = accounts.find((item) => item.id === id && item.deleted !== true)

  const [checking, setChecking] = useState(false)
  const [actualText, setActualText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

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

      {/* ScreenHeader only takes a text title, so this one repeats its styles to fit the icon. */}
      <header>
        <p className="mb-2 font-mono text-xs font-normal uppercase leading-snug tracking-[0.08em] text-fg/60">
          {`${ACCOUNT_KIND_LABELS[account.kind]} · ${formatLastChecked(account.lastCheckedAt)}`}
        </p>
        <h1 className="flex items-center gap-3 text-[56px] font-bold leading-none tracking-[-0.03em] text-fg lg:text-[72px]">
          <ItemIcon value={account.emoji} className="h-10 w-10 shrink-0 lg:h-12 lg:w-12" />
          <span className="min-w-0 break-words">{account.name}</span>
        </h1>
      </header>

      <div className="space-y-3 rounded-[28px] border border-ink/8 bg-mist p-5">
        <p className="text-sm font-medium text-ink/55">Current balance</p>
        <BigAmount centavos={currentBalance} size="xl" />
        <p className="text-xs text-ink/55">Opening balance: {formatPeso(account.openingBalance)}</p>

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
        <p role="status" className="rounded-2xl bg-mist px-4 py-3 text-sm font-medium text-ink">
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
                  className={amountHighlight(formatSignedPeso(impact))}
                  tone={meta.tone}
                  icon={meta.icon}
                  label={label}
                  name={meta.title}
                  amount={
                    <span className={amountTone(formatSignedPeso(impact))}>
                      {formatSignedPeso(impact)}
                    </span>
                  }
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

      <button
        type="button"
        onClick={() => setDeleting(true)}
        className="min-h-[44px] w-full rounded-[12px] px-4 text-sm text-bad transition duration-150 hover:bg-bad/10 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
      >
        Delete account
      </button>

      <Sheet open={deleting} onClose={() => setDeleting(false)} title={`Delete ${account.name}?`}>
        <DeleteAccountForm
          account={account}
          balance={currentBalance}
          freeAfter={freeToSpend(
            accounts.filter((item) => item.id !== account.id),
            jars,
            entries,
          )}
          others={accounts.filter((item) => item.id !== account.id && !item.archived)}
          presets={presets.filter((item) => !item.archived && item.accountId === account.id)}
          onClose={() => setDeleting(false)}
          onDeleted={(snapshot) =>
            navigate('/accounts', { replace: true, state: { deletedAccount: snapshot } })
          }
        />
      </Sheet>
    </section>
  )
}
