import { jarSaved } from '../data/ledger'
import { formatPeso } from '../data/money'
import type { Entry, Jar } from '../data/types'

export interface PinnedJarsProps {
  jars: readonly Jar[]
  entries: readonly Entry[]
}

/** Up to 3 pinned jars as plum cards with saved/target and a progress bar; renders nothing if none. */
export function PinnedJars({ jars, entries }: PinnedJarsProps) {
  const pinned = jars
    .filter((jar) => !jar.archived && jar.pinOrder !== null)
    .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0))
    .slice(0, 3)

  if (pinned.length === 0) return null

  return (
    <section aria-label="Pinned jars" className="space-y-3">
      <h2 className="text-[15px] font-medium text-ink/50">Pinned jars</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {pinned.map((jar) => {
          const saved = jarSaved(jar, entries)
          // Clamp so a withdrawal below zero or an overshoot never breaks the bar width.
          const percent = jar.target > 0 ? Math.min(100, Math.max(0, (saved / jar.target) * 100)) : 0
          return (
            <li
              key={jar.id}
              className="rounded-[28px] border border-white/10 bg-plum p-4 text-white"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg"
                >
                  {jar.emoji}
                </span>
                <p className="min-w-0 truncate text-lg font-semibold tracking-tight">{jar.name}</p>
              </div>
              <p className="mt-3 text-sm font-medium tabular-nums text-white/80">
                {formatPeso(saved)} / {formatPeso(jar.target)}
              </p>
              <div
                role="progressbar"
                aria-label={`${jar.name} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15"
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
