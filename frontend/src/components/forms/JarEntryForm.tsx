import { useState, type FormEvent } from 'react'
import { jarSaved } from '../../data/ledger'
import { formatPeso } from '../../data/money'
import { addEntry, editEntry } from '../../data/repo'
import type { Entry, Jar } from '../../data/types'
import { AmountInput, FormSubmitButton, SelectField, TextField } from './FormParts'
import { centavosToInputString, parsePesoInput, type JarMode } from './form-helpers'

export interface JarEntryFormProps {
  jars: Jar[]
  entries: Entry[]
  initialEntry?: Entry
  defaultMode?: JarMode
  onSaved: (entry: Entry) => void
}

/** Form for adding to or withdrawing from a goal jar, enforcing jarSaved and reason rules. */
export function JarEntryForm({
  jars,
  entries,
  initialEntry,
  defaultMode = 'add',
  onSaved,
}: JarEntryFormProps) {
  const availableJars = jars.filter((jar) => !jar.archived || jar.id === initialEntry?.jarId)

  const [jarId, setJarId] = useState(() => initialEntry?.jarId ?? '')
  const [mode, setMode] = useState<JarMode>(() =>
    initialEntry ? (initialEntry.type === 'jar_withdraw' ? 'withdraw' : 'add') : defaultMode,
  )
  const [amountRaw, setAmountRaw] = useState(() =>
    initialEntry ? centavosToInputString(initialEntry.amount) : '',
  )
  const [amountTouched, setAmountTouched] = useState(false)
  const [reason, setReason] = useState(() => initialEntry?.note ?? '')
  const [reasonTouched, setReasonTouched] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const effectiveJarId = jarId || availableJars[0]?.id || ''
  const selectedJar = availableJars.find((jar) => jar.id === effectiveJarId)

  let availableSaved = selectedJar ? jarSaved(selectedJar, entries) : 0
  if (selectedJar && initialEntry && initialEntry.jarId === selectedJar.id) {
    if (initialEntry.type === 'jar_withdraw') {
      availableSaved += initialEntry.amount
    } else if (initialEntry.type === 'jar_add') {
      availableSaved -= initialEntry.amount
    }
  }

  const parsedAmount = parsePesoInput(amountRaw, { allowZero: false, required: true })
  const baseAmountError = amountRaw.trim().length > 0 || amountTouched ? parsedAmount.error : null
  const exceedsSaved =
    mode === 'withdraw' && parsedAmount.centavos !== null && parsedAmount.centavos > availableSaved

  const amountError =
    baseAmountError ??
    (exceedsSaved ? `Cannot exceed saved balance (${formatPeso(availableSaved)})` : null)

  const reasonMissing = reason.trim().length === 0
  const reasonError =
    mode === 'withdraw' && reasonMissing && (reasonTouched || amountRaw.trim().length > 0)
      ? 'Reason is required for jar withdrawals'
      : null

  const isValid =
    Boolean(selectedJar) &&
    parsedAmount.centavos !== null &&
    !exceedsSaved &&
    (mode === 'add' || !reasonMissing)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAmountTouched(true)
    setReasonTouched(true)
    if (!isValid || parsedAmount.centavos === null) return

    const entryType = mode === 'add' ? 'jar_add' : 'jar_withdraw'
    setSubmitting(true)
    setSubmitError(null)
    try {
      const saved = initialEntry
        ? await editEntry(initialEntry.id, {
            type: entryType,
            jarId: effectiveJarId,
            amount: parsedAmount.centavos,
            note: reason.trim(),
          })
        : await addEntry({
            type: entryType,
            jarId: effectiveJarId,
            amount: parsedAmount.centavos,
            note: reason.trim(),
          })
      onSaved(saved)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save jar entry')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <SelectField
        id="jar-select"
        label="Jar"
        value={effectiveJarId}
        onChange={setJarId}
        error={availableJars.length === 0 ? 'Create a jar first.' : null}
        hint={selectedJar ? `Saved: ${formatPeso(availableSaved)}` : null}
      >
        {availableJars.length === 0 ? (
          <option value="">No jars</option>
        ) : (
          availableJars.map((jar) => (
            <option key={jar.id} value={jar.id}>
              {jar.emoji} {jar.name}
            </option>
          ))
        )}
      </SelectField>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-ink">Action</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Jar action">
          <button
            type="button"
            aria-pressed={mode === 'add'}
            onClick={() => setMode('add')}
            className={`min-h-[44px] rounded-2xl border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              mode === 'add'
                ? 'border-plum bg-plum text-white'
                : 'border-ink/10 bg-mist text-ink hover:bg-ink/8'
            }`}
          >
            Add
          </button>
          <button
            type="button"
            aria-pressed={mode === 'withdraw'}
            onClick={() => setMode('withdraw')}
            className={`min-h-[44px] rounded-2xl border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              mode === 'withdraw'
                ? 'border-plum bg-plum text-white'
                : 'border-ink/10 bg-mist text-ink hover:bg-ink/8'
            }`}
          >
            Withdraw
          </button>
        </div>
      </div>

      <AmountInput
        id="jar-amount"
        label="Amount"
        value={amountRaw}
        onChange={setAmountRaw}
        onBlur={() => setAmountTouched(true)}
        error={amountError}
        autoFocus
      />

      <TextField
        id="jar-reason"
        label={mode === 'withdraw' ? 'Reason' : 'Note'}
        value={reason}
        onChange={setReason}
        onBlur={() => setReasonTouched(true)}
        placeholder={mode === 'withdraw' ? 'Why are you withdrawing?' : 'Optional note'}
        error={reasonError}
      />

      {submitError ? (
        <p role="alert" className="text-xs font-medium text-plum">
          {submitError}
        </p>
      ) : null}

      <FormSubmitButton
        label={initialEntry ? 'Save changes' : mode === 'add' ? 'Add to jar' : 'Withdraw from jar'}
        disabled={!isValid}
        submitting={submitting}
      />
    </form>
  )
}
