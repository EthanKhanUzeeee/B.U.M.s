import { jarSaved } from '../data/ledger'
import { formatPeso } from '../data/money'
import type { Entry, Jar } from '../data/types'
import { ItemIcon } from './ItemIcon'

export interface PinnedJarsProps {
  jars: readonly Jar[]
  entries: readonly Entry[]
}

/** Up to 3 pinned jars as tile cards with saved/target and a progress bar; renders nothing if none. */
export function PinnedJars({ jars, entries }: PinnedJarsProps) {
  const pinned = jars
    .filter((jar) => !jar.archived && jar.pinOrder !== null)
    .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0))
    .slice(0, 3)

  if (pinned.length === 0) return null

  return (
    <section aria-label="Pinned jars" className="space-y-3">
      <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-fg/60">Pinned jars</h2>
      <ul className="grid grid-cols-1 gap-3 sm:max-lg:grid-flow-col sm:max-lg:auto-cols-[minmax(0,1fr)] sm:max-lg:grid-cols-none">
        {pinned.map((jar) => {
          const saved = jarSaved(jar, entries)
          // Clamp so a withdrawal below zero or an overshoot never breaks the bar width.
          const percent =
            jar.target > 0 ? Math.min(100, Math.max(0, (saved / jar.target) * 100)) : 0
          return (
            <li key={jar.id} className="rounded-[20px] bg-tile p-4 text-fg">
              <div className="flex items-center gap-3 md:max-xl:flex-col md:max-xl:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fg/10">
                  <ItemIcon value={jar.emoji} />
                </span>
                <p className="max-w-full min-w-0 truncate text-xl font-medium">{jar.name}</p>
              </div>
              <p className="mt-3 font-mono text-sm tabular-nums text-fg/60">
                {formatPeso(saved)} / {formatPeso(jar.target)}
              </p>
              <div
                role="progressbar"
                aria-label={`${jar.name} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-fg/10"
              >
                <div className="h-full rounded-full bg-pink" style={{ width: `${percent}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
