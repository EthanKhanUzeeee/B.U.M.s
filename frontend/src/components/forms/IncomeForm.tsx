import { useState, type FormEvent } from 'react'
import { addEntry, editEntry } from '../../data/repo'
import type { Account, Entry } from '../../data/types'
import { AmountInput, FormSubmitButton, SelectField, TextField } from './FormParts'
import { centavosToInputString, parsePesoInput } from './form-helpers'

export interface IncomeFormProps {
  accounts: Account[]
  initialEntry?: Entry
  onSaved: (entry: Entry) => void
}

/** Form for recording or editing an income entry. */
export function IncomeForm({ accounts, initialEntry, onSaved }: IncomeFormProps) {
  const availableAccounts = accounts.filter(
    (account) => !account.archived || account.id === initialEntry?.accountId,
  )

  const [amountRaw, setAmountRaw] = useState(() =>
    initialEntry ? centavosToInputString(initialEntry.amount) : '',
  )
  const [amountTouched, setAmountTouched] = useState(false)
  const [accountId, setAccountId] = useState(() => initialEntry?.accountId ?? '')
  const [note, setNote] = useState(() => initialEntry?.note ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const effectiveAccountId = accountId || availableAccounts[0]?.id || ''
  const parsedAmount = parsePesoInput(amountRaw, { allowZero: false, required: true })
  const amountError = amountRaw.trim().length > 0 || amountTouched ? parsedAmount.error : null

  const isValid = parsedAmount.centavos !== null && Boolean(effectiveAccountId)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAmountTouched(true)
    if (!isValid || parsedAmount.centavos === null) return

    setSubmitting(true)
    setSubmitError(null)
    try {
      const saved = initialEntry
        ? await editEntry(initialEntry.id, {
            amount: parsedAmount.centavos,
            accountId: effectiveAccountId,
            note: note.trim(),
          })
        : await addEntry({
            type: 'income',
            amount: parsedAmount.centavos,
            accountId: effectiveAccountId,
            note: note.trim(),
          })
      onSaved(saved)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save income')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AmountInput
        id="income-amount"
        label="Amount"
        value={amountRaw}
        onChange={setAmountRaw}
        onBlur={() => setAmountTouched(true)}
        error={amountError}
        autoFocus
      />

      <SelectField
        id="income-account"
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

      <TextField
        id="income-note"
        label="Note"
        value={note}
        onChange={setNote}
        placeholder="Allowance, salary, gift..."
      />

      {submitError ? (
        <p role="alert" className="text-xs font-medium text-plum">
          {submitError}
        </p>
      ) : null}

      <FormSubmitButton
        label={initialEntry ? 'Save changes' : 'Save income'}
        disabled={!isValid}
        submitting={submitting}
      />
    </form>
  )
}
