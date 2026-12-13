import { useState, type FormEvent } from 'react'
import { accountBalance } from '../../data/ledger'
import { formatPeso } from '../../data/money'
import { addEntry, editEntry } from '../../data/repo'
import type { Account, Entry } from '../../data/types'
import { BigAmount } from '../BigAmount'
import { AmountInput, FormSubmitButton, SelectField, TextField } from './FormParts'
import { centavosToInputString, parsePesoInput } from './form-helpers'

export interface AdjustmentFormProps {
  accounts: Account[]
  entries: Entry[]
  initialEntry?: Entry
  onSaved: (entry: Entry) => void
}

/** Form for reconciling an account's real balance into a signed adjustment delta. */
export function AdjustmentForm({ accounts, entries, initialEntry, onSaved }: AdjustmentFormProps) {
  const availableAccounts = accounts.filter(
    (account) => !account.archived || account.id === initialEntry?.accountId,
  )

  const [accountId, setAccountId] = useState(() => initialEntry?.accountId ?? '')
  const effectiveAccountId = accountId || availableAccounts[0]?.id || ''
  const selectedAccount = availableAccounts.find((account) => account.id === effectiveAccountId)

  const baseBalance = selectedAccount
    ? accountBalance(selectedAccount, entries) -
      (initialEntry &&
      initialEntry.type === 'adjustment' &&
      initialEntry.accountId === selectedAccount.id
        ? (initialEntry.delta ?? 0)
        : 0)
    : 0

  const [realBalanceRaw, setRealBalanceRaw] = useState(() => {
    if (initialEntry && selectedAccount) {
      return centavosToInputString(baseBalance + (initialEntry.delta ?? 0))
    }
    return ''
  })
  const [balanceTouched, setBalanceTouched] = useState(false)
  const [note, setNote] = useState(() => initialEntry?.note ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const parsedBalance = parsePesoInput(realBalanceRaw, { allowZero: true, required: true })
  const balanceError =
    realBalanceRaw.trim().length > 0 || balanceTouched ? parsedBalance.error : null

  const delta =
    parsedBalance.centavos !== null && selectedAccount ? parsedBalance.centavos - baseBalance : null

  const formattedDelta =
    delta === null
      ? null
      : delta > 0
        ? `+${formatPeso(delta)}`
        : delta < 0
          ? `−${formatPeso(Math.abs(delta))}`
          : formatPeso(0)

  const isValid = Boolean(selectedAccount) && delta !== null && delta !== 0

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBalanceTouched(true)
    if (!isValid || delta === null) return

    setSubmitting(true)
    setSubmitError(null)
    try {
      const saved = initialEntry
        ? await editEntry(initialEntry.id, {
            accountId: effectiveAccountId,
            amount: 0,
            delta,
            note: note.trim(),
          })
        : await addEntry({
            type: 'adjustment',
            accountId: effectiveAccountId,
            amount: 0,
            delta,
            note: note.trim(),
          })
      onSaved(saved)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save adjustment')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <SelectField
        id="adjustment-account"
        label="Account"
        value={effectiveAccountId}
        onChange={setAccountId}
        error={availableAccounts.length === 0 ? 'Add an account first.' : null}
      >
        {availableAccounts.length === 0 ? (
          <option value="">No accounts</option>
        ) : (
          availableAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.emoji} {account.name}
            </option>
          ))
        )}
      </SelectField>

      {selectedAccount ? (
        <div className="rounded-2xl bg-mist px-4 py-3">
          <p className="text-xs font-medium text-ink/55">Current tracked balance</p>
          <BigAmount centavos={baseBalance} className="mt-1 text-2xl" />
        </div>
      ) : null}

      <AmountInput
        id="adjustment-real-balance"
        label="Real balance"
        value={realBalanceRaw}
        onChange={setRealBalanceRaw}
        onBlur={() => setBalanceTouched(true)}
        error={balanceError}
        autoFocus
      />

      {delta !== null ? (
        <div
          data-testid="adjustment-delta"
          className="flex items-center justify-between rounded-2xl border border-ink/8 bg-white px-4 py-3 text-sm"
        >
          <span className="font-medium text-ink/65">Computed adjustment</span>
          <span className="font-semibold tracking-tight text-ink tabular-nums">
            {formattedDelta}
          </span>
        </div>
      ) : null}

      {delta === 0 ? (
        <p className="text-xs font-medium text-plum">
          Real balance already matches the tracked balance.
        </p>
      ) : null}

      <TextField
        id="adjustment-note"
        label="Note"
        value={note}
        onChange={setNote}
        placeholder="Reason for adjustment"
      />

      {submitError ? (
        <p role="alert" className="text-xs font-medium text-plum">
          {submitError}
        </p>
      ) : null}

      <FormSubmitButton
        label={initialEntry ? 'Save changes' : 'Save adjustment'}
        disabled={!isValid}
        submitting={submitting}
      />
    </form>
  )
}
