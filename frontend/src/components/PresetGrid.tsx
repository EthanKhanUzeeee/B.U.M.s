import { useRef } from 'react'
import { formatPeso } from '../data/money'
import type { Category, Preset } from '../data/types'
import { PlusIcon } from './Icons'

export interface PresetGridProps {
  presets: readonly Preset[]
  categories: readonly Category[]
  onTap: (preset: Preset) => void
  onEdit: (preset: Preset) => void
  onCustom: () => void
}

const LONG_PRESS_MS = 500

/** Active presets sorted by most used, as one-tap tiles, plus a "+ Custom" tile. */
export function PresetGrid({ presets, categories, onTap, onEdit, onCustom }: PresetGridProps) {
  const kindById = new Map(categories.map((category) => [category.id, category.kind]))
  const sorted = presets
    .filter((preset) => !preset.archived)
    .sort((a, b) => b.useCount - a.useCount || a.name.localeCompare(b.name))

  return (
    <section aria-label="Presets" className="space-y-3">
      <h2 className="text-[15px] font-medium text-ink/50">One-tap</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {sorted.map((preset) => (
          <li key={preset.id}>
            <PresetTile
              preset={preset}
              isWant={kindById.get(preset.categoryId) === 'want'}
              onTap={onTap}
              onEdit={onEdit}
            />
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={onCustom}
            className="flex h-full min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-[24px] border border-dashed border-ink/20 bg-white p-4 text-ink transition-colors hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <PlusIcon className="h-5 w-5" />
            <span className="text-sm font-semibold">+ Custom</span>
          </button>
        </li>
      </ul>
    </section>
  )
}

interface PresetTileProps {
  preset: Preset
  isWant: boolean
  onTap: (preset: Preset) => void
  onEdit: (preset: Preset) => void
}

function PresetTile({ preset, isWant, onTap, onEdit }: PresetTileProps) {
  const timerRef = useRef<number | null>(null)
  // After a long-press fires, the following click must not also log an expense.
  const longPressedRef = useRef(false)

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  function handlePointerDown() {
    longPressedRef.current = false
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true
      timerRef.current = null
      onEdit(preset)
    }, LONG_PRESS_MS)
  }

  function handleClick() {
    if (longPressedRef.current) {
      longPressedRef.current = false
      return
    }
    onTap(preset)
  }

  const tone = isWant ? 'bg-blush border-pink/15' : 'bg-mist border-ink/6'

  return (
    <div className={`relative h-full rounded-[24px] border ${tone}`}>
      <button
        type="button"
        aria-label={`Log ${preset.name} ${formatPeso(preset.amount)}`}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={clearTimer}
        onPointerLeave={clearTimer}
        onPointerCancel={clearTimer}
        onContextMenu={(event) => event.preventDefault()}
        className="flex h-full min-h-[112px] w-full select-none flex-col items-start justify-between gap-2 rounded-[24px] p-4 text-left text-ink transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg shadow-xs ring-1 ring-ink/8"
        >
          {preset.emoji}
        </span>
        <span className="block w-full">
          <span className="block truncate text-base font-semibold tracking-tight">
            {preset.name}
          </span>
          <span className="block text-sm font-medium tabular-nums text-ink/60">
            {formatPeso(preset.amount)}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Edit ${preset.name} preset`}
        onClick={() => onEdit(preset)}
        className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full text-ink/40 transition-colors hover:bg-white/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </div>
  )
}
