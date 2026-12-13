import { useState, type FormEvent } from 'react'
import { addEntry, editEntry } from '../../data/repo'
import type { Account, Entry } from '../../data/types'
import { AmountInput, FormSubmitButton, SelectField, TextField } from './FormParts'
import { centavosToInputString, parsePesoInput } from './form-helpers'

export interface TransferFormProps {
  accounts: Account[]
  initialEntry?: Entry
  onSaved: (entry: Entry) => void
}

/** Form for recording or editing a transfer between two different accounts. */
export function TransferForm({ accounts, initialEntry, onSaved }: TransferFormProps) {
  const availableAccounts = accounts.filter(
    (account) =>
      !account.archived ||
      account.id === initialEntry?.accountId ||
      account.id === initialEntry?.toAccountId,
  )

  const [fromId, setFromId] = useState(() => initialEntry?.accountId ?? '')
  const [toId, setToId] = useState(() => initialEntry?.toAccountId ?? '')
  const [amountRaw, setAmountRaw] = useState(() =>
    initialEntry ? centavosToInputString(initialEntry.amount) : '',
  )
  const [amountTouched, setAmountTouched] = useState(false)
  const [feeRaw, setFeeRaw] = useState(() =>
    initialEntry ? centavosToInputString(initialEntry.fee) : '0',
  )
  const [feeTouched, setFeeTouched] = useState(false)
  const [note, setNote] = useState(() => initialEntry?.note ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const effectiveFromId = fromId || availableAccounts[0]?.id || ''
  const effectiveToId =
    toId ||
    availableAccounts.find((account) => account.id !== effectiveFromId)?.id ||
    availableAccounts[0]?.id ||
    ''

  const sameAccount =
    Boolean(effectiveFromId) && Boolean(effectiveToId) && effectiveFromId === effectiveToId
  const notEnoughAccounts = availableAccounts.length < 2

  const parsedAmount = parsePesoInput(amountRaw, { allowZero: false, required: true })
  const amountError = amountRaw.trim().length > 0 || amountTouched ? parsedAmount.error : null

  const feeTrimmed = feeRaw.trim()
  const parsedFee =
    feeTrimmed.length === 0
      ? { centavos: 0, error: null }
      : parsePesoInput(feeTrimmed, { allowZero: true, required: false })
  const feeError = feeTrimmed.length > 0 || feeTouched ? parsedFee.error : null

  const isValid =
    !notEnoughAccounts &&
    !sameAccount &&
    parsedAmount.centavos !== null &&
    parsedFee.centavos !== null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAmountTouched(true)
    setFeeTouched(true)
    if (!isValid || parsedAmount.centavos === null || parsedFee.centavos === null) return

    setSubmitting(true)
    setSubmitError(null)
    try {
      const saved = initialEntry
        ? await editEntry(initialEntry.id, {
            accountId: effectiveFromId,
            toAccountId: effectiveToId,
            amount: parsedAmount.centavos,
            fee: parsedFee.centavos,
            note: note.trim(),
          })
        : await addEntry({
            type: 'transfer',
            accountId: effectiveFromId,
            toAccountId: effectiveToId,
            amount: parsedAmount.centavos,
            fee: parsedFee.centavos,
            note: note.trim(),
          })
      onSaved(saved)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save transfer')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField
          id="transfer-from"
          label="From"
          value={effectiveFromId}
          onChange={setFromId}
          error={notEnoughAccounts ? 'Need at least two accounts.' : null}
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

        <SelectField
          id="transfer-to"
          label="To"
          value={effectiveToId}
          onChange={setToId}
          error={sameAccount ? 'From and To accounts must differ.' : null}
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
      </div>

      <AmountInput
        id="transfer-amount"
        label="Amount"
        value={amountRaw}
        onChange={setAmountRaw}
        onBlur={() => setAmountTouched(true)}
        error={amountError}
        autoFocus
      />

      <AmountInput
        id="transfer-fee"
        label="Fee"
        value={feeRaw}
        onChange={setFeeRaw}
        onBlur={() => setFeeTouched(true)}
        error={feeError}
        placeholder="0.00"
      />

      <TextField
        id="transfer-note"
        label="Note"
        value={note}
        onChange={setNote}
        placeholder="Optional note"
      />

      {submitError ? (
        <p role="alert" className="text-xs font-medium text-plum">
          {submitError}
        </p>
      ) : null}

      <FormSubmitButton
        label={initialEntry ? 'Save changes' : 'Save transfer'}
        disabled={!isValid}
        submitting={submitting}
      />
    </form>
  )
}
