import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { BigAmount } from '../components/BigAmount'
import { CardStack } from '../components/CardStack'
import { IconPicker } from '../components/IconPicker'
import { ItemIcon } from '../components/ItemIcon'
import { resolveIconKey } from '../components/item-icons'
import { ScreenHeader } from '../components/ScreenHeader'
import { StackCard } from '../components/StackCard'
import { UndoBar } from '../components/UndoBar'
import { accountBalance, totalBalance } from '../data/ledger'
import { restoreAccount, upsert, type DeletedAccountSnapshot } from '../data/repo'
import type { AccountKind } from '../data/types'
import { useAccounts, useEntries } from '../hooks/useLiveData'
import {
  ACCOUNT_ICON_CHOICES,
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KIND_OPTIONS,
  formatLastChecked,
  parsePesoInput,
} from './accounts-helpers'

export function AccountsScreen() {
  const navigate = useNavigate()
  const accounts = useAccounts()
  const entries = useEntries()
  const location = useLocation()

  const passed = (location.state as { deletedAccount?: DeletedAccountSnapshot } | null)
    ?.deletedAccount
  const [deleted, setDeleted] = useState(passed ?? null)
  const dismissUndo = useCallback(() => setDeleted(null), [])

  // Keep the snapshot only in component state so a refresh or going back cannot replay the toast.
  useEffect(() => {
    if (passed) {
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [passed, location.pathname, navigate])

  async function handleUndo() {
    if (!deleted) return
    setDeleted(null)
    await restoreAccount(deleted)
  }

  const activeAccounts = accounts.filter((account) => !account.archived)
  const totalCentavos = totalBalance(accounts, entries)

  const [showAddForm, setShowAddForm] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountKind>('cash')
  const [emoji, setEmoji] = useState<string>('cash')
  const [balanceText, setBalanceText] = useState('0')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function handleKindChange(nextKind: AccountKind) {
    const previousDefault =
      ACCOUNT_KIND_OPTIONS.find((option) => option.value === kind)?.defaultIcon ?? 'cash'
    const nextDefault =
      ACCOUNT_KIND_OPTIONS.find((option) => option.value === nextKind)?.defaultIcon ?? 'cash'
    setKind(nextKind)
    if (resolveIconKey(emoji) === previousDefault) {
      setEmoji(nextDefault)
    }
  }

  function resetForm() {
    setName('')
    setKind('cash')
    setEmoji('cash')
    setBalanceText('0')
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Account name is required.')
      return
    }

    const parsedBalance = parsePesoInput(balanceText)
    if (!parsedBalance.ok) {
      setError(parsedBalance.error)
      return
    }

    setSaving(true)
    setError(null)

    try {
      await upsert('accounts', {
        name: trimmedName,
        kind,
        emoji,
        openingBalance: parsedBalance.centavos,
        lastCheckedAt: null,
        archived: false,
      })
      resetForm()
      setShowAddForm(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-6">
      <ScreenHeader
        label="Your money"
        title="Accounts"
        rightSlot={
          <button
            type="button"
            onClick={() => {
              resetForm()
              setShowAddForm(true)
            }}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-ink px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            + Add <span className="max-sm:sr-only">account</span>
          </button>
        }
      />

      <div className="space-y-1.5" data-testid="accounts-total">
        <p className="text-sm font-medium text-ink/55">Total balance</p>
        <BigAmount centavos={totalCentavos} size="xl" />
      </div>

      {activeAccounts.length > 0 ? (
        <CardStack className="lg:grid lg:grid-cols-2 lg:gap-4 xl:grid-cols-3 lg:[&>*]:pb-4! lg:[&>*+*]:mt-0!">
          {activeAccounts.map((account) => {
            const balance = accountBalance(account, entries)
            return (
              <StackCard
                key={account.id}
                tone="need"
                icon={<ItemIcon value={account.emoji} />}
                label={`${ACCOUNT_KIND_LABELS[account.kind]} · ${formatLastChecked(account.lastCheckedAt)}`}
                name={account.name}
                centavos={balance}
                onClick={() => navigate(`/accounts/${account.id}`)}
              />
            )
          })}
        </CardStack>
      ) : (
        <div className="rounded-[28px] border border-ink/8 bg-mist p-5 text-sm text-ink/65">
          No accounts yet. Add your cash, bank, or e-wallet to start tracking balances.
        </div>
      )}

      {showAddForm ? (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-[28px] border border-ink/8 bg-mist p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight text-ink">Add account</h2>
            <button
              type="button"
              onClick={() => {
                resetForm()
                setShowAddForm(false)
              }}
              className="min-h-[44px] rounded-full px-3 text-sm font-medium text-ink/60 transition-colors hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Cancel
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="add-account-name" className="block text-xs font-medium text-ink/65">
              Account name
            </label>
            <input
              id="add-account-name"
              type="text"
              placeholder="e.g. GCash, BPI, Cash"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-4 text-base text-ink placeholder:text-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink/65">Kind</span>
            <div role="group" aria-label="Account kind" className="grid grid-cols-3 gap-2">
              {ACCOUNT_KIND_OPTIONS.map((option) => {
                const selected = kind === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleKindChange(option.value)}
                    className={`min-h-[44px] rounded-2xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      selected
                        ? 'bg-ink text-white'
                        : 'bg-white text-ink/75 ring-1 ring-ink/10 hover:bg-blush'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <div className="space-y-1.5">
              <label
                htmlFor="add-account-balance"
                className="block text-xs font-medium text-ink/65"
              >
                Opening balance (₱)
              </label>
              <input
                id="add-account-balance"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={balanceText}
                onChange={(event) => setBalanceText(event.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-4 text-base text-ink tabular-nums placeholder:text-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              />
            </div>
          </div>

          <IconPicker
            label="Icon"
            value={emoji}
            onChange={setEmoji}
            options={ACCOUNT_ICON_CHOICES}
          />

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
            {saving ? 'Saving...' : 'Save account'}
          </button>
        </form>
      ) : null}

      <UndoBar
        open={deleted !== null}
        message={deleted ? `Deleted ${deleted.account.name}` : ''}
        onUndo={handleUndo}
        onDismiss={dismissUndo}
      />
    </section>
  )
}
