import { useCallback, useEffect, useRef, useState } from 'react'
import { formatPeso } from '../data/money'
import { db } from '../data/db'
import type { Category, Entry, Preset } from '../data/types'
import { evaluateTradeoff } from '../features/tradeoff'
import { PlusIcon } from './Icons'
import { ItemIcon } from './ItemIcon'
import { TradeoffCard, type TradeoffAlert } from './TradeoffCard'

export interface PresetGridProps {
  presets: readonly Preset[]
  categories: readonly Category[]
  onTap: (preset: Preset) => void
  onEdit: (preset: Preset) => void
  onCustom: () => void
}

const LONG_PRESS_MS = 500
const POLL_MS = 100
// Give up waiting for the tapped preset's entry after about 5 s.
const POLL_TRIES = 50

/** Wait for the expense the parent logs for a preset tap, or give up after ~5 s. */
async function waitForPresetEntry(
  presetId: string,
  tappedAt: number,
  handledIds: ReadonlySet<string>,
): Promise<Entry | undefined> {
  for (let attempt = 0; attempt < POLL_TRIES; attempt += 1) {
    const found = await db.entries
      .filter(
        (entry) =>
          entry.type === 'expense' &&
          entry.presetId === presetId &&
          entry.supersedes === null &&
          !entry.voided &&
          !handledIds.has(entry.id) &&
          Date.parse(entry.updatedAt) >= tappedAt,
      )
      .first()
    if (found) return found
    await new Promise((resolve) => window.setTimeout(resolve, POLL_MS))
  }
  return undefined
}

/** Active presets sorted by most used, as one-tap tiles, plus a "+ Custom" tile. */
export function PresetGrid({ presets, onTap, onEdit, onCustom }: PresetGridProps) {
  const [alert, setAlert] = useState<TradeoffAlert | null>(null)
  const dismissAlert = useCallback(() => setAlert(null), [])
  const handledIdsRef = useRef(new Set<string>())
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // The parent logs the entry; check it for a trade-off alert in the background so logging is
  // never blocked or delayed. Polling Dexie (not a live query) keeps the grid from re-rendering.
  async function checkTap(preset: Preset, tappedAt: number) {
    const logged = await waitForPresetEntry(preset.id, tappedAt, handledIdsRef.current)
    if (!logged || !mountedRef.current) return
    handledIdsRef.current.add(logged.id)
    const message = await evaluateTradeoff(logged, preset.name.toLowerCase())
    if (message && mountedRef.current) setAlert({ entryId: logged.id, message })
  }

  function handleTap(preset: Preset) {
    // updatedAt has whole-second precision, so compare from the start of this second.
    const tappedAt = Math.floor(Date.now() / 1000) * 1000
    onTap(preset)
    void checkTap(preset, tappedAt)
  }

  const sorted = presets
    .filter((preset) => !preset.archived)
    .sort((a, b) => b.useCount - a.useCount || a.name.localeCompare(b.name))

  return (
    <section aria-label="Presets" className="space-y-3 lg:flex lg:flex-1 lg:flex-col">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-fg/60">One-tap</h2>
        {/* Sidebar-era header action from md; the dashed tile below stays for mobile only. */}
        <button
          type="button"
          onClick={onCustom}
          className="hidden min-h-[44px] items-center gap-2 rounded-full bg-tile px-4 text-sm font-medium text-fg transition-colors hover:bg-raised active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink md:inline-flex"
        >
          <span>+ Custom</span>
        </button>
      </div>
      <ul
        className={`grid grid-cols-2 gap-3 lg:flex-1 lg:auto-rows-fr lg:grid-cols-2 lg:gap-4 ${
          sorted.length % 3 === 0 ? 'sm:grid-cols-3' : ''
        }`}
      >
        {sorted.map((preset) => (
          <li key={preset.id}>
            <PresetTile preset={preset} onTap={handleTap} onEdit={onEdit} />
          </li>
        ))}
        <li className="md:hidden">
          <button
            type="button"
            onClick={onCustom}
            className="flex h-full min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-fg/10 p-4 text-fg transition-colors hover:bg-raised active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          >
            <PlusIcon className="h-5 w-5" />
            <span className="text-sm font-medium">+ Custom</span>
          </button>
        </li>
      </ul>
      <TradeoffCard alert={alert} onDismiss={dismissAlert} />
    </section>
  )
}

interface PresetTileProps {
  preset: Preset
  onTap: (preset: Preset) => void
  onEdit: (preset: Preset) => void
}

function PresetTile({ preset, onTap, onEdit }: PresetTileProps) {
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

  return (
    <div className="relative h-full rounded-[20px] bg-tile transition-colors hover:bg-raised">
      <button
        type="button"
        aria-label={`Log ${preset.name} ${formatPeso(preset.amount)}`}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={clearTimer}
        onPointerLeave={clearTimer}
        onPointerCancel={clearTimer}
        onContextMenu={(event) => event.preventDefault()}
        className="flex h-full min-h-[112px] w-full select-none flex-col items-start justify-between gap-2 rounded-[20px] p-4 text-left text-fg transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-raised">
          <ItemIcon value={preset.emoji} className="h-6 w-6" />
        </span>
        <span className="block w-full">
          <span className="block truncate text-base font-medium">{preset.name}</span>
          <span className="block font-mono text-sm tabular-nums text-fg/60">
            {formatPeso(preset.amount)}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Edit ${preset.name} preset`}
        onClick={() => onEdit(preset)}
        className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full text-fg/40 transition-colors hover:bg-raised hover:text-fg active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </div>
  )
}
