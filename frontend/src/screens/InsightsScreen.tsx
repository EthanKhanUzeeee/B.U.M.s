import { useState } from 'react'
import { BigAmount } from '../components/BigAmount'
import { CardStack } from '../components/CardStack'
import { ItemIcon } from '../components/ItemIcon'
import { ScreenHeader } from '../components/ScreenHeader'
import { StackCard } from '../components/StackCard'
import { liveEntries } from '../data/ledger'
import { formatPeso } from '../data/money'
import type { Category, CategoryKind, Entry } from '../data/types'
import { addDays, localDateKey } from '../features/tradeoff'
import { useCategories, useEntries, useSettingsStatus } from '../hooks/useLiveData'

const DAY_LETTERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

const HATCH_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--color-blush) 0 5px, color-mix(in srgb, var(--color-pink) 22%, var(--color-blush)) 5px 7px)',
}

/** Monday (YYYY-MM-DD) of the week containing a day. */
function mondayOf(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  const weekday = (new Date(year, month - 1, date).getDay() + 6) % 7
  return addDays(day, -weekday)
}

function shortDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
  })
}

interface CategoryTotal {
  category: Category | undefined
  categoryId: string
  total: number
}

interface WeekSummary {
  total: number
  perDay: number[]
  byCategory: CategoryTotal[]
  wants: number
  needs: number
  regretted: number
  fees: number
}

function summarizeWeek(
  entries: readonly Entry[],
  categories: readonly Category[],
  monday: string,
): WeekSummary {
  const days = DAY_LETTERS.map((_, index) => addDays(monday, index))
  const sunday = days[6]
  const kindById = new Map<string, CategoryKind>(categories.map((c) => [c.id, c.kind]))
  const categoryTotals = new Map<string, number>()
  const summary: WeekSummary = {
    total: 0,
    perDay: days.map(() => 0),
    byCategory: [],
    wants: 0,
    needs: 0,
    regretted: 0,
    fees: 0,
  }

  for (const entry of liveEntries(entries)) {
    const day = entry.occurredAt.slice(0, 10)
    if (day < monday || day > sunday) continue
    const dayIndex = days.indexOf(day)

    if (entry.type === 'expense') {
      summary.total += entry.amount
      summary.perDay[dayIndex] += entry.amount
      if (entry.verdict === 'regret') summary.regretted += entry.amount
      const categoryId = entry.categoryId ?? ''
      categoryTotals.set(categoryId, (categoryTotals.get(categoryId) ?? 0) + entry.amount)
      if (kindById.get(categoryId) === 'want') {
        summary.wants += entry.amount
      } else {
        summary.needs += entry.amount
      }
    } else if (entry.type === 'transfer' && entry.fee > 0) {
      summary.total += entry.fee
      summary.perDay[dayIndex] += entry.fee
      summary.fees += entry.fee
    }
  }

  summary.byCategory = [...categoryTotals.entries()]
    .map(([categoryId, total]) => ({
      categoryId,
      total,
      category: categories.find((c) => c.id === categoryId),
    }))
    .sort((a, b) => b.total - a.total)

  return summary
}

/** Weekly view of where money went: day bars, category cards, wants/needs, regrets, fees. */
export function InsightsScreen() {
  const entries = useEntries()
  const categories = useCategories()
  const { settings } = useSettingsStatus()

  const today = localDateKey()
  const thisMonday = mondayOf(today)
  const [monday, setMonday] = useState(thisMonday)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const days = DAY_LETTERS.map((_, index) => addDays(monday, index))
  const sunday = days[6]
  const summary = summarizeWeek(entries, categories, monday)
  const isThisWeek = monday === thisMonday
  const selected =
    selectedDay && days.includes(selectedDay) ? selectedDay : isThisWeek ? today : monday
  const selectedIndex = days.indexOf(selected)
  const maxDay = Math.max(...summary.perDay, 1)
  const streak = settings?.streak ?? 0
  const hasSpending = summary.total > 0
  const summaryRows = [
    { label: 'Wants', value: formatPeso(summary.wants) },
    { label: 'Needs', value: formatPeso(summary.needs) },
    { label: 'Regretted', value: formatPeso(summary.regretted) },
    { label: 'Fees paid', value: formatPeso(summary.fees) },
    { label: 'Check-in streak', value: `${streak} ${streak === 1 ? 'day' : 'days'}` },
  ]

  function changeWeek(weeks: number) {
    setMonday((current) => addDays(current, weeks * 7))
    setSelectedDay(null)
  }

  const navButtonClass =
    'flex h-11 w-11 items-center justify-center rounded-full bg-mist text-xl text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40'

  return (
    <section className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
      <div className="lg:col-span-2">
        <ScreenHeader label="This week" title="Insights" />
      </div>

      <div className="space-y-6 lg:col-span-2 lg:flex lg:flex-row-reverse lg:items-end lg:justify-between lg:space-y-0">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => changeWeek(-1)}
            className={navButtonClass}
          >
            ‹
          </button>
          <p className="text-[15px] font-medium text-ink/60" data-testid="week-range">
            {shortDate(monday)} – {shortDate(sunday)}
          </p>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => changeWeek(1)}
            disabled={isThisWeek}
            className={navButtonClass}
          >
            ›
          </button>
        </div>

        <div>
          <p className="mb-1 text-[15px] font-medium text-ink/50">Spent this week</p>
          <div data-testid="week-total">
            <BigAmount centavos={summary.total} size="xl" />
          </div>
        </div>
      </div>

      <div>
        {hasSpending ? (
          <div className="rounded-[28px] bg-white p-4 ring-1 ring-ink/6">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-ink/55">{shortDate(selected)}</p>
              <p className="text-lg font-semibold tabular-nums text-ink" data-testid="day-total">
                {formatPeso(summary.perDay[selectedIndex] ?? 0)}
              </p>
            </div>
            <div
              className="flex h-40 items-end lg:h-64 justify-between gap-1"
              role="group"
              aria-label="Spending by day"
            >
              {days.map((day, index) => {
                const isSelected = index === selectedIndex
                const height = Math.max((summary.perDay[index] / maxDay) * 100, 6)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={`${DAY_LETTERS[index]} ${formatPeso(summary.perDay[index])}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDay(day)}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span
                      className={`w-full max-w-[40px] rounded-full ${isSelected ? 'bg-ink' : ''}`}
                      style={{ height: `${height}%`, ...(isSelected ? {} : HATCH_STYLE) }}
                    />
                    <span
                      className={`text-xs font-medium ${isSelected ? 'text-ink' : 'text-ink/50'}`}
                    >
                      {DAY_LETTERS[index]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div
            className="flex h-40 items-center justify-center rounded-[28px] bg-blush px-6 lg:h-full"
            data-testid="empty-week"
          >
            <p className="text-center text-base font-medium text-ink/60">
              No spending recorded this week
            </p>
          </div>
        )}
      </div>

      <div>
        <div className="rounded-[28px] bg-white p-4 ring-1 ring-ink/6 lg:flex lg:h-full lg:flex-col">
          <h2 className="mb-2 text-[15px] font-medium text-ink/50">Week summary</h2>
          <ul
            className="text-[15px] font-medium text-ink lg:flex lg:flex-1 lg:flex-col"
            aria-label="Week summary"
          >
            {summaryRows.map((row) => (
              <li
                key={row.label}
                className="flex items-center justify-between gap-3 border-b border-ink/6 py-2.5 last:border-b-0 last:pb-0 first:pt-0 lg:flex-1"
              >
                <span className="text-ink/60">{row.label}</span>
                <span className="tabular-nums text-ink">{row.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {summary.byCategory.length > 0 ? (
        <div className="space-y-3 lg:col-span-2">
          <h2 className="text-[15px] font-medium text-ink/50">By category</h2>
          <CardStack className="lg:grid lg:grid-cols-2 lg:gap-4 xl:grid-cols-3 lg:[&>*]:pb-4! lg:[&>*+*]:mt-0!">
            {summary.byCategory.map(({ categoryId, category, total }) => (
              <StackCard
                key={categoryId || 'uncategorized'}
                tone={category?.kind === 'want' ? 'want' : 'need'}
                icon={category ? <ItemIcon value={category.emoji} /> : undefined}
                label={category?.kind === 'want' ? 'Want' : 'Need'}
                name={category?.name ?? 'Uncategorized'}
                centavos={total}
              />
            ))}
          </CardStack>
        </div>
      ) : null}
    </section>
  )
}
