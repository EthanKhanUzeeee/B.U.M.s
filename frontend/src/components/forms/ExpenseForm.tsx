import { useState, type FormEvent } from 'react'
import { addEntry, editEntry } from '../../data/repo'
import type { Account, Category, Entry } from '../../data/types'
import { ItemIcon } from '../ItemIcon'
import { AmountInput, FormSubmitButton, SelectField, TextField } from './FormParts'
import {
  centavosToInputString,
  fromDateTimeLocalValue,
  parsePesoInput,
  toDateTimeLocalValue,
} from './form-helpers'

export interface ExpenseFormProps {
  accounts: Account[]
  categories: Category[]
  initialEntry?: Entry
  onSaved: (entry: Entry) => void
}

/** Form for recording or editing an expense entry. */
export function ExpenseForm({ accounts, categories, initialEntry, onSaved }: ExpenseFormProps) {
  const availableAccounts = accounts.filter(
    (account) => !account.archived || account.id === initialEntry?.accountId,
  )
  const availableCategories = categories.filter(
    (category) => !category.archived || category.id === initialEntry?.categoryId,
  )

  const [amountRaw, setAmountRaw] = useState(() =>
    initialEntry ? centavosToInputString(initialEntry.amount) : '',
  )
  const [amountTouched, setAmountTouched] = useState(false)
  const [categoryId, setCategoryId] = useState(() => initialEntry?.categoryId ?? '')
  const [accountId, setAccountId] = useState(() => initialEntry?.accountId ?? '')
  const [dateTime, setDateTime] = useState(() => toDateTimeLocalValue(initialEntry?.occurredAt))
  const [note, setNote] = useState(() => initialEntry?.note ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const effectiveCategoryId = categoryId || availableCategories[0]?.id || ''
  const effectiveAccountId = accountId || availableAccounts[0]?.id || ''

  const parsedAmount = parsePesoInput(amountRaw, { allowZero: false, required: true })
  const amountError = amountRaw.trim().length > 0 || amountTouched ? parsedAmount.error : null

  const isValid =
    parsedAmount.centavos !== null &&
    Boolean(effectiveCategoryId) &&
    Boolean(effectiveAccountId) &&
    Boolean(dateTime)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAmountTouched(true)
    if (!isValid || parsedAmount.centavos === null) return

    setSubmitting(true)
    setSubmitError(null)
    try {
      const occurredAt = fromDateTimeLocalValue(dateTime)
      const saved = initialEntry
        ? await editEntry(initialEntry.id, {
            amount: parsedAmount.centavos,
            categoryId: effectiveCategoryId,
            accountId: effectiveAccountId,
            occurredAt,
            note: note.trim(),
          })
        : await addEntry({
            type: 'expense',
            amount: parsedAmount.centavos,
            categoryId: effectiveCategoryId,
            accountId: effectiveAccountId,
            occurredAt,
            note: note.trim(),
          })
      onSaved(saved)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save expense')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AmountInput
        id="expense-amount"
        label="Amount"
        value={amountRaw}
        onChange={setAmountRaw}
        onBlur={() => setAmountTouched(true)}
        error={amountError}
        autoFocus
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Category</legend>
        {availableCategories.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
            {availableCategories.map((category) => {
              const selected = category.id === effectiveCategoryId
              const chipTone = selected
                ? 'border-ink bg-ink text-white'
                : category.kind === 'want'
                  ? 'border-ink/10 bg-blush text-ink hover:bg-pink/15'
                  : 'border-ink/10 bg-mist text-ink hover:bg-ink/8'
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategoryId(category.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${chipTone}`}
                >
                  <ItemIcon value={category.emoji} className="h-5 w-5 shrink-0" />
                  {category.name}
                </button>
              )
            })}
          </div>
        ) : (
          <p className="text-xs font-medium text-plum">Add a category first.</p>
        )}
      </fieldset>

      <SelectField
        id="expense-account"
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
              {account.name}
            </option>
          ))
        )}
      </SelectField>

      <div className="space-y-1.5">
        <label htmlFor="expense-datetime" className="block text-sm font-medium text-ink">
          Date & time
        </label>
        <input
          id="expense-datetime"
          type="datetime-local"
          value={dateTime}
          onChange={(event) => setDateTime(event.target.value)}
          className="min-h-[48px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink focus:bg-white focus:outline-2 focus:outline-offset-0 focus:outline-ink"
        />
      </div>

      <TextField
        id="expense-note"
        label="Note"
        value={note}
        onChange={setNote}
        placeholder="What was this for?"
      />

      {submitError ? (
        <p role="alert" className="text-xs font-medium text-plum">
          {submitError}
        </p>
      ) : null}

      <FormSubmitButton
        label={initialEntry ? 'Save changes' : 'Save expense'}
        disabled={!isValid}
        submitting={submitting}
      />
    </form>
  )
}
