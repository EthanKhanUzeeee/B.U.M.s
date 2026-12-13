import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Entry } from '../data/types'
import { evaluateTradeoff } from '../features/tradeoff'
import { useAccounts, useCategories, useEntries, useJars } from '../hooks/useLiveData'
import { AdjustmentForm } from './forms/AdjustmentForm'
import { ExpenseForm } from './forms/ExpenseForm'
import { IncomeForm } from './forms/IncomeForm'
import { JarEntryForm } from './forms/JarEntryForm'
import { TransferForm } from './forms/TransferForm'
import { formTitle, parseAddQueryParam, type ParsedAddParam } from './forms/form-helpers'
import { ArrowDownLeftIcon, ArrowUpRightIcon, JarsIcon, RepeatIcon, SlidersIcon } from './Icons'
import { Sheet } from './Sheet'
import { TradeoffCard, type TradeoffAlert } from './TradeoffCard'

const MENU_ITEMS = [
  {
    form: 'expense',
    label: 'Expense',
    description: 'Log money spent from an account',
    icon: ArrowUpRightIcon,
  },
  {
    form: 'transfer',
    label: 'Transfer',
    description: 'Move funds between accounts',
    icon: RepeatIcon,
  },
  {
    form: 'income',
    label: 'Income',
    description: 'Record salary or incoming funds',
    icon: ArrowDownLeftIcon,
  },
  {
    form: 'jar',
    label: 'Jar entry',
    description: 'Add to or spend from a goal jar',
    icon: JarsIcon,
  },
  {
    form: 'adjustment',
    label: 'Adjustment',
    description: 'Reconcile an account balance',
    icon: SlidersIcon,
  },
] as const

export interface EntryFormProps {
  form: ParsedAddParam
  initialEntry?: Entry
  onSaved: (entry: Entry) => void
}

/** Renders the matching entry form with live data; shared by the + sheet and Activity edit. */
export function EntryForm({ form, initialEntry, onSaved }: EntryFormProps) {
  const accounts = useAccounts()
  const categories = useCategories()
  const jars = useJars()
  const entries = useEntries()

  switch (form.form) {
    case 'expense':
      return (
        <ExpenseForm
          accounts={accounts}
          categories={categories}
          initialEntry={initialEntry}
          onSaved={onSaved}
        />
      )
    case 'transfer':
      return <TransferForm accounts={accounts} initialEntry={initialEntry} onSaved={onSaved} />
    case 'income':
      return <IncomeForm accounts={accounts} initialEntry={initialEntry} onSaved={onSaved} />
    case 'jar':
      return (
        <JarEntryForm
          // Remount when the requested mode changes so the add/withdraw default applies.
          key={form.jarMode ?? 'add'}
          jars={jars}
          entries={entries}
          initialEntry={initialEntry}
          defaultMode={form.jarMode}
          onSaved={onSaved}
        />
      )
    case 'adjustment':
      return (
        <AdjustmentForm
          accounts={accounts}
          entries={entries}
          initialEntry={initialEntry}
          onSaved={onSaved}
        />
      )
  }
}

export interface AddSheetProps {
  open: boolean
  onClose: () => void
}

/**
 * The + sheet: a menu of entry types, each opening its form in the same sheet.
 * Also opens straight to a form when the URL has `?add=<type>`.
 */
export function AddSheet({ open, onClose }: AddSheetProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlForm = parseAddQueryParam(searchParams.get('add'))
  const [chosen, setChosen] = useState<ParsedAddParam | null>(null)
  const [alert, setAlert] = useState<TradeoffAlert | null>(null)
  const dismissAlert = useCallback(() => setAlert(null), [])

  const active = chosen ?? urlForm
  const isOpen = open || urlForm !== null

  function clearAddParam() {
    if (!searchParams.has('add')) return
    const next = new URLSearchParams(searchParams)
    next.delete('add')
    setSearchParams(next, { replace: true })
  }

  function handleClose() {
    setChosen(null)
    clearAddParam()
    onClose()
  }

  function handleSaved(entry: Entry) {
    handleClose()
    if (entry.type !== 'expense') return
    // Runs after the sheet closes so saving is never held up by the alert check.
    void evaluateTradeoff(entry, entry.note.trim() || undefined).then((message) => {
      if (message) setAlert({ entryId: entry.id, message })
    })
  }

  function handleBack() {
    setChosen(null)
    clearAddParam()
    // A URL-opened form has no menu behind it unless the + sheet is also open.
    if (!open) onClose()
  }

  const backButton = active ? (
    <button
      type="button"
      aria-label="Back to entry types"
      onClick={handleBack}
      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-mist hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <span aria-hidden="true" className="text-xl leading-none">
        ←
      </span>
    </button>
  ) : undefined

  return (
    <>
      <Sheet
        open={isOpen}
        onClose={handleClose}
        title={active ? formTitle(active.form) : 'New entry'}
        headerLeft={open ? backButton : undefined}
      >
        {active ? (
          <EntryForm form={active} onSaved={handleSaved} />
        ) : (
          <ul className="space-y-2">
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.form}>
                  <button
                    type="button"
                    onClick={() => setChosen({ form: item.form })}
                    className="flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl bg-mist px-4 py-3 text-left transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-xs ring-1 ring-ink/8">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-semibold tracking-tight text-ink">
                        {item.label}
                      </span>
                      <span className="block text-xs text-ink/55">{item.description}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Sheet>
      <TradeoffCard alert={alert} onDismiss={dismissAlert} />
    </>
  )
}
