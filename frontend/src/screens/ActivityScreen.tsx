import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { amountHighlight, amountTone } from '../components/amount-tone'
import { EntryForm } from '../components/AddSheet'
import {
  formatDayHeading,
  formForEntry,
  formTitle,
  toLocalDateKey,
} from '../components/forms/form-helpers'
import { ItemIcon } from '../components/ItemIcon'
import { ArrowDownLeftIcon, ArrowUpRightIcon, RepeatIcon, SlidersIcon } from '../components/Icons'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { liveEntries } from '../data/ledger'
import { formatPeso } from '../data/money'
import { voidEntry } from '../data/repo'
import type { Account, Category, Entry, Jar } from '../data/types'
import { useAccounts, useCategories, useEntries, useJars } from '../hooks/useLiveData'

type TypeFilter = 'expense' | 'income' | 'transfer' | 'jar' | 'adjustment'

const TYPE_FILTERS: ReadonlyArray<{ id: TypeFilter; label: string }> = [
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'jar', label: 'Jar' },
  { id: 'adjustment', label: 'Adjustment' },
]

function matchesType(entry: Entry, filter: TypeFilter): boolean {
  if (filter === 'jar') return entry.type === 'jar_add' || entry.type === 'jar_withdraw'
  return entry.type === filter
}

function formatTime(occurredAt: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(occurredAt)
  if (!match) return ''
  const hours = Number(match[1])
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${match[2]} ${suffix}`
}

interface Lookups {
  accounts: Map<string, Account>
  categories: Map<string, Category>
  jars: Map<string, Jar>
}

interface EntryView {
  icon: ReactNode
  name: string
  label: string
  amount: string
}

function describeEntry(entry: Entry, lookups: Lookups): EntryView {
  const accountName = (id: string | null) =>
    (id ? lookups.accounts.get(id)?.name : undefined) ?? 'Unknown account'
  const time = formatTime(entry.occurredAt)
  const withTime = (text: string) => (time ? `${text} · ${time}` : text)

  switch (entry.type) {
    case 'expense': {
      const category = entry.categoryId ? lookups.categories.get(entry.categoryId) : undefined
      return {
        icon: category ? (
          <ItemIcon value={category.emoji} />
        ) : (
          <ArrowUpRightIcon className="h-5 w-5" />
        ),
        name: category?.name ?? 'Expense',
        label: withTime(accountName(entry.accountId)),
        amount: `−${formatPeso(entry.amount)}`,
      }
    }
    case 'income':
      return {
        icon: <ArrowDownLeftIcon className="h-5 w-5" />,
        name: entry.note || 'Income',
        label: withTime(accountName(entry.accountId)),
        amount: `+${formatPeso(entry.amount)}`,
      }
    case 'transfer': {
      const feeText = entry.fee > 0 ? ` · fee ${formatPeso(entry.fee)}` : ''
      return {
        icon: <RepeatIcon className="h-5 w-5" />,
        name: `${accountName(entry.accountId)} → ${accountName(entry.toAccountId)}`,
        label: withTime(`Transfer${feeText}`),
        amount: formatPeso(entry.amount),
      }
    }
    case 'jar_add':
    case 'jar_withdraw': {
      const jar = entry.jarId ? lookups.jars.get(entry.jarId) : undefined
      const adding = entry.type === 'jar_add'
      return {
        icon: <ItemIcon value={jar?.emoji ?? 'jar'} />,
        name: jar?.name ?? 'Jar',
        label: withTime(adding ? 'Added to jar' : `Withdrawn · ${entry.note}`),
        amount: `${adding ? '+' : '−'}${formatPeso(entry.amount)}`,
      }
    }
    case 'adjustment': {
      const delta = entry.delta ?? 0
      return {
        icon: <SlidersIcon className="h-5 w-5" />,
        name: 'Adjustment',
        label: withTime(accountName(entry.accountId)),
        amount: `${delta < 0 ? '−' : '+'}${formatPeso(Math.abs(delta))}`,
      }
    }
  }
}

interface ChipProps {
  selected: boolean
  onClick: () => void
  children: ReactNode
}

function Chip({ selected, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap lg:px-3 transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink ${
        selected ? 'bg-raised text-fg' : 'bg-tile text-fg/60 hover:bg-raised hover:text-fg'
      }`}
    >
      {children}
    </button>
  )
}

interface ChipRowProps<T extends string> {
  label: string
  value: T | null
  options: ReadonlyArray<{ id: T; label: string; icon?: string }>
  onChange: (value: T | null) => void
}

function ChipRow<T extends string>({ label, value, options, onChange }: ChipRowProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      <Chip selected={value === null} onClick={() => onChange(null)}>
        All
      </Chip>
      {options.map((option) => (
        <Chip
          key={option.id}
          selected={value === option.id}
          onClick={() => onChange(value === option.id ? null : option.id)}
        >
          {option.icon !== undefined ? <ItemIcon value={option.icon} /> : null}
          {option.label}
        </Chip>
      ))}
    </div>
  )
}

interface FilterBlockProps {
  label: string
  htmlFor?: string
  children: ReactNode
}

/**
 * One filter entry. Below `lg` the blocks stack as the existing chip rows; at `lg`
 * they line up in the toolbar and the label names the group.
 */
function FilterBlock({ label, htmlFor, children }: FilterBlockProps) {
  const labelClass = 'hidden font-mono text-xs tracking-[0.08em] text-fg/60 uppercase lg:block'
  return (
    <div className="space-y-2 lg:min-w-0 lg:space-y-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
        </label>
      ) : (
        <p className={labelClass}>{label}</p>
      )}
      {children}
    </div>
  )
}

const primaryActionClass =
  'min-h-[44px] rounded-xl bg-pink px-5 text-sm font-medium text-canvas transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

const secondaryActionClass =
  'min-h-[44px] rounded-xl bg-raised px-5 text-sm font-medium text-fg transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

interface EmptyStateProps {
  title: string
  action?: ReactNode
}

/** Empty ledger: a geometric graphic, one line and the next action. */
function EmptyState({ title, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="h-16 w-16 text-fg/40"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="32" cy="32" r="24" />
        <path d="M16 48 48 16" />
      </svg>
      <p className="text-base text-fg">{title}</p>
      {action}
    </div>
  )
}

/** Full ledger of live entries grouped by day, with filters and tap-to-edit or delete. */
export function ActivityScreen() {
  const accounts = useAccounts()
  const categories = useCategories()
  const jars = useJars()
  const entries = useEntries()
  const navigate = useNavigate()

  const [accountFilter, setAccountFilter] = useState<string | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<TypeFilter | null>(null)
  const [selected, setSelected] = useState<Entry | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const lookups = useMemo<Lookups>(
    () => ({
      accounts: new Map(accounts.map((a) => [a.id, a])),
      categories: new Map(categories.map((c) => [c.id, c])),
      jars: new Map(jars.map((j) => [j.id, j])),
    }),
    [accounts, categories, jars],
  )

  const allEntries = useMemo(() => liveEntries(entries), [entries])

  const groups = useMemo(() => {
    const filtered = allEntries
      .filter(
        (entry) =>
          accountFilter === null ||
          entry.accountId === accountFilter ||
          entry.toAccountId === accountFilter,
      )
      .filter((entry) => categoryFilter === null || entry.categoryId === categoryFilter)
      .filter((entry) => typeFilter === null || matchesType(entry, typeFilter))
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))

    const byDay = new Map<string, Entry[]>()
    for (const entry of filtered) {
      const key = toLocalDateKey(entry.occurredAt)
      const list = byDay.get(key)
      if (list) list.push(entry)
      else byDay.set(key, [entry])
    }
    return [...byDay.entries()]
  }, [allEntries, accountFilter, categoryFilter, typeFilter])

  const accountOptions = accounts
    .filter((a) => !a.archived)
    .map((a) => ({ id: a.id, label: a.name, icon: a.emoji }))
  const categoryOptions = categories
    .filter((c) => !c.archived)
    .map((c) => ({ id: c.id, label: c.name, icon: c.emoji }))

  function closeEntrySheet() {
    setSelected(null)
    setConfirmingDelete(false)
    setDeleteError(null)
  }

  function clearFilters() {
    setAccountFilter(null)
    setCategoryFilter(null)
    setTypeFilter(null)
  }

  async function handleDelete() {
    if (!selected) return
    try {
      await voidEntry(selected.id)
      closeEntrySheet()
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Failed to delete entry')
    }
  }

  const selectedForm = selected ? formForEntry(selected) : null

  return (
    <section className="space-y-6">
      <ScreenHeader label="Everything" title="Activity" />

      <div className="space-y-2 lg:flex lg:items-start lg:justify-between lg:gap-6 lg:space-y-0 lg:rounded-[20px] lg:bg-tile lg:p-4">
        <FilterBlock label="Account">
          <ChipRow
            label="Filter by account"
            value={accountFilter}
            options={accountOptions}
            onChange={setAccountFilter}
          />
        </FilterBlock>

        <FilterBlock label="Category" htmlFor="activity-category-filter">
          <div className="lg:hidden">
            <ChipRow
              label="Filter by category"
              value={categoryFilter}
              options={categoryOptions}
              onChange={setCategoryFilter}
            />
          </div>
          <select
            id="activity-category-filter"
            value={categoryFilter ?? ''}
            onChange={(event) =>
              setCategoryFilter(event.target.value === '' ? null : event.target.value)
            }
            className="hidden min-h-[44px] w-44 rounded-full bg-raised px-4 text-sm font-medium text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink lg:mt-0 lg:block"
          >
            <option value="">All categories</option>
            {categoryOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </FilterBlock>

        <FilterBlock label="Type">
          <ChipRow
            label="Filter by type"
            value={typeFilter}
            options={TYPE_FILTERS}
            onChange={setTypeFilter}
          />
        </FilterBlock>
      </div>

      <div className="space-y-6">
        {groups.length === 0 ? (
          allEntries.length === 0 ? (
            <EmptyState
              title="No transactions yet"
              action={
                <button
                  type="button"
                  onClick={() => navigate('?add=expense')}
                  className={primaryActionClass}
                >
                  Add expense
                </button>
              }
            />
          ) : (
            <EmptyState
              title="No matching transactions"
              action={
                <button type="button" onClick={clearFilters} className={secondaryActionClass}>
                  Clear filters
                </button>
              }
            />
          )
        ) : (
          groups.map(([dayKey, dayEntries]) => (
            <div key={dayKey} className="space-y-2">
              <h2 className="font-mono text-xs tracking-[0.08em] text-fg/60 uppercase">
                {formatDayHeading(dayKey)}
              </h2>
              <div className="border-t border-fg/10">
                {dayEntries.map((entry) => {
                  const view = describeEntry(entry, lookups)
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelected(entry)}
                      className={`flex h-14 w-full cursor-pointer items-center gap-3 border-b border-fg/10 px-3 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-raised active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink ${amountHighlight(view.amount)}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center text-fg/60">
                        {view.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base leading-5 font-medium text-fg">
                          {view.name}
                        </span>
                        <span className="block truncate font-mono text-xs tracking-[0.08em] text-fg/60 uppercase">
                          {view.label}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-right font-mono text-base tabular-nums ${amountTone(view.amount)}`}
                      >
                        {view.amount}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <Sheet
        open={selected !== null}
        onClose={closeEntrySheet}
        title={selectedForm ? `Edit ${formTitle(selectedForm.form).toLowerCase()}` : 'Edit entry'}
      >
        {selected && selectedForm ? (
          <div className="space-y-4">
            <EntryForm
              key={selected.id}
              form={selectedForm}
              initialEntry={selected}
              onSaved={closeEntrySheet}
            />
            {confirmingDelete ? (
              <div className="space-y-3 rounded-2xl bg-raised p-4">
                <p className="text-sm font-medium text-fg">Delete this entry?</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="min-h-[44px] rounded-xl bg-tile text-sm font-medium text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="min-h-[44px] rounded-xl bg-bad text-sm font-medium text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
                  >
                    Confirm delete
                  </button>
                </div>
                {deleteError ? (
                  <p role="alert" className="text-xs font-medium text-bad">
                    {deleteError}
                  </p>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="min-h-[44px] w-full rounded-full text-sm font-medium text-bad hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
              >
                Delete entry
              </button>
            )}
          </div>
        ) : null}
      </Sheet>
    </section>
  )
}
