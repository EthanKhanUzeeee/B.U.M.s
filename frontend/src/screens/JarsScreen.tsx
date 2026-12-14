import { useCallback, useState, type FormEvent } from 'react'
import { CardStack } from '../components/CardStack'
import { JarEditor, type JarEditorValues } from '../components/JarEditor'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { StackCard } from '../components/StackCard'
import { UndoBar } from '../components/UndoBar'
import { freeToSpend, jarSaved, totalBalance } from '../data/ledger'
import { formatPeso, splitPeso, toCentavos } from '../data/money'
import { addEntry, upsert, voidEntry } from '../data/repo'
import type { Jar } from '../data/types'
import { useAccounts, useEntries, useJars } from '../hooks/useLiveData'

const PIN_SLOTS = [1, 2, 3] as const
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

type JarMoveMode = 'add' | 'withdraw'

interface JarMoveState {
  jar: Jar
  mode: JarMoveMode
}

interface UndoState {
  entryId: string
  message: string
}

function parseLocalDate(yyyyMmDd: string): Date | null {
  const match = DATE_PATTERN.exec(yyyyMmDd.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const parsed = new Date(year, month, day)
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month || parsed.getDate() !== day) {
    return null
  }
  return parsed
}

function suggestedWeeklyCentavos(
  targetCentavos: number,
  savedCentavos: number,
  deadline: string | null,
  now: Date = new Date(),
): number | null {
  if (!deadline) return null
  const deadlineDate = parseLocalDate(deadline)
  if (!deadlineDate) return null

  const remaining = Math.max(0, targetCentavos - savedCentavos)
  if (remaining === 0) return 0

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const daysLeft = Math.round((deadlineDate.getTime() - today.getTime()) / 86_400_000)

  if (daysLeft <= 7) {
    return Math.ceil(remaining / 100) * 100
  }

  return Math.ceil((remaining * 7) / (daysLeft * 100)) * 100
}

function formatWholePeso(centavos: number): string {
  return splitPeso(centavos).whole
}

function parsePositiveCentavos(raw: string): number | null {
  try {
    const centavos = toCentavos(raw)
    return centavos > 0 ? centavos : null
  } catch {
    return null
  }
}

function sortActiveJars(jars: readonly Jar[]): Jar[] {
  return [...jars].sort((a, b) => {
    const aPin = a.pinOrder ?? Number.POSITIVE_INFINITY
    const bPin = b.pinOrder ?? Number.POSITIVE_INFINITY
    if (aPin !== bPin) return aPin - bPin
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  })
}

interface JarMoveFormProps {
  jar: Jar
  mode: JarMoveMode
  saved: number
  onClose: () => void
  onCompleted: (entryId: string, message: string) => void
}

function JarMoveForm({ jar, mode, saved, onClose, onCompleted }: JarMoveFormProps) {
  const [amountText, setAmountText] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const isWithdraw = mode === 'withdraw'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const amountCentavos = parsePositiveCentavos(amountText)
    if (amountCentavos === null) {
      setError('Enter an amount greater than ₱0.')
      return
    }

    const trimmedReason = reason.trim()
    if (isWithdraw) {
      if (amountCentavos > saved) {
        setError(`Withdraw amount cannot exceed saved (${formatPeso(saved)}).`)
        return
      }
      if (!trimmedReason) {
        setError('A one-line reason is required to withdraw.')
        return
      }
    }

    setError(null)
    setSaving(true)
    try {
      const entry = await addEntry({
        type: isWithdraw ? 'jar_withdraw' : 'jar_add',
        amount: amountCentavos,
        jarId: jar.id,
        note: isWithdraw ? trimmedReason : '',
      })
      const verb = isWithdraw ? 'Withdrew' : 'Added'
      const preposition = isWithdraw ? 'from' : 'to'
      onCompleted(entry.id, `${verb} ${formatPeso(amountCentavos)} ${preposition} ${jar.name}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl bg-mist px-4 py-3">
        <span className="text-sm font-semibold text-ink">
          {jar.emoji} {jar.name}
        </span>
        <span className="text-sm font-medium text-ink/70 tabular-nums">
          Saved {formatPeso(saved)} / {formatPeso(jar.target)}
        </span>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="jar-move-amount" className="block text-xs font-medium text-ink/70">
          Amount (₱)
        </label>
        <input
          id="jar-move-amount"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink tabular-nums placeholder:text-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        />
      </div>

      {isWithdraw ? (
        <div className="space-y-1.5">
          <label htmlFor="jar-move-reason" className="block text-xs font-medium text-ink/70">
            Reason
          </label>
          <input
            id="jar-move-reason"
            type="text"
            placeholder="One-line reason for withdrawing"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink placeholder:text-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-2.5 text-sm font-medium text-plum">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-full bg-mist px-4 text-sm font-semibold text-ink transition-colors hover:bg-ink/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {saving ? 'Saving...' : isWithdraw ? 'Withdraw' : 'Add to jar'}
        </button>
      </div>
    </form>
  )
}

/** Savings jars screen for creating, pinning, funding, and withdrawing from goal jars. */
export function JarsScreen() {
  const accounts = useAccounts()
  const jars = useJars()
  const entries = useEntries()

  const activeJars = sortActiveJars(jars.filter((jar) => !jar.archived))
  const archivedJars = jars.filter((jar) => jar.archived)

  const totalCentavos = totalBalance(accounts, entries)
  const freeCentavos = freeToSpend(accounts, jars, entries)
  const reservedCentavos = totalCentavos - freeCentavos

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingJar, setEditingJar] = useState<Jar | null>(null)
  const [jarMove, setJarMove] = useState<JarMoveState | null>(null)
  const [pinMessage, setPinMessage] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [undoState, setUndoState] = useState<UndoState | null>(null)

  const dismissUndo = useCallback(() => {
    setUndoState(null)
  }, [])

  async function handleUndo() {
    if (!undoState) return
    const { entryId } = undoState
    setUndoState(null)
    await voidEntry(entryId)
  }

  async function handleSaveJar(values: JarEditorValues) {
    if (editingJar) {
      await upsert('jars', {
        ...editingJar,
        name: values.name,
        emoji: values.emoji,
        target: values.target,
        deadline: values.deadline,
      })
    } else {
      await upsert('jars', {
        name: values.name,
        emoji: values.emoji,
        target: values.target,
        deadline: values.deadline,
        pinOrder: null,
        archived: false,
      })
    }
    setEditorOpen(false)
    setEditingJar(null)
  }

  async function handleArchiveJar(jar: Jar) {
    await upsert('jars', {
      ...jar,
      archived: true,
      pinOrder: null,
    })
    setEditorOpen(false)
    setEditingJar(null)
  }

  async function handleUnarchiveJar(jar: Jar) {
    await upsert('jars', {
      ...jar,
      archived: false,
    })
  }

  async function handleTogglePin(jar: Jar) {
    if (jar.pinOrder !== null) {
      setPinMessage(null)
      await upsert('jars', { ...jar, pinOrder: null })
      return
    }

    const pinnedJars = activeJars.filter((item) => item.pinOrder !== null)
    if (pinnedJars.length >= 3) {
      setPinMessage('You can pin up to 3 jars. Unpin one first.')
      return
    }

    const usedSlots = new Set(pinnedJars.map((item) => item.pinOrder))
    const nextSlot = PIN_SLOTS.find((slot) => !usedSlots.has(slot)) ?? 1
    setPinMessage(null)
    await upsert('jars', { ...jar, pinOrder: nextSlot })
  }

  const moveJarSaved = jarMove ? jarSaved(jarMove.jar, entries) : 0

  return (
    <section className="space-y-5">
      <div className="space-y-2">
        <ScreenHeader
          label="Saving for"
          title="Jars"
          rightSlot={
            <button
              type="button"
              onClick={() => {
                setPinMessage(null)
                setEditingJar(null)
                setEditorOpen(true)
              }}
              className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              + New jar
            </button>
          }
        />

        <p data-testid="jars-summary" className="text-sm font-medium text-ink/70 tabular-nums">
          Reserved {formatPeso(reservedCentavos)} · Free to spend {formatPeso(freeCentavos)}
        </p>
      </div>

      {pinMessage ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-2.5 text-sm font-medium text-plum">
          {pinMessage}
        </p>
      ) : null}

      {activeJars.length > 0 ? (
        <CardStack className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 xl:grid-cols-3 lg:[&>*]:pb-0! lg:[&>*+*]:mt-0!">
          {activeJars.map((jar) => {
            const saved = jarSaved(jar, entries)
            const reached = saved >= jar.target
            const progressPct =
              jar.target > 0
                ? Math.min(100, Math.max(0, Math.round((saved / jar.target) * 100)))
                : saved > 0
                  ? 100
                  : 0
            const weeklyCentavos = suggestedWeeklyCentavos(jar.target, saved, jar.deadline)
            const isPinned = jar.pinOrder !== null

            return (
              <article
                key={jar.id}
                data-testid={`jar-card-${jar.id}`}
                className="overflow-hidden rounded-[28px] bg-plum text-white shadow-sm ring-1 ring-white/15"
              >
                <StackCard
                  tone="jar"
                  icon={jar.emoji}
                  label={isPinned ? `Pinned #${jar.pinOrder}` : 'Goal jar'}
                  name={jar.name}
                  amount={
                    <span>
                      <span>{formatPeso(saved)}</span>{' '}
                      <span className="text-sm font-medium text-white/75">
                        / {formatPeso(jar.target)}
                      </span>
                    </span>
                  }
                  className="border-none"
                />

                <div className="space-y-3 px-5 pb-5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-white/80">
                      <span>{progressPct}% saved</span>
                      {reached ? (
                        <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-plum">
                          Reached
                        </span>
                      ) : null}
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${jar.name} progress`}
                      aria-valuenow={progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-white/20"
                    >
                      <div
                        className="h-full rounded-full bg-pink transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {jar.deadline && weeklyCentavos !== null ? (
                    <p className="text-xs font-medium text-white/85 tabular-nums">
                      Deadline {jar.deadline} · Suggested {formatWholePeso(weeklyCentavos)}/week
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setJarMove({ jar, mode: 'add' })}
                      className="min-h-[44px] rounded-full bg-white px-4 text-sm font-semibold text-plum transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setJarMove({ jar, mode: 'withdraw' })}
                      className="min-h-[44px] rounded-full bg-white/15 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Withdraw
                    </button>
                    <button
                      type="button"
                      aria-pressed={isPinned}
                      onClick={() => handleTogglePin(jar)}
                      className={`min-h-[44px] rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                        isPinned
                          ? 'bg-white/25 text-white ring-1 ring-white/40'
                          : 'bg-white/10 text-white/90 hover:bg-white/20'
                      }`}
                    >
                      {isPinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPinMessage(null)
                        setEditingJar(jar)
                        setEditorOpen(true)
                      }}
                      className="ml-auto min-h-[44px] rounded-full px-3 text-sm font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </CardStack>
      ) : (
        <div className="space-y-3 rounded-[28px] border border-ink/8 bg-mist p-5">
          <p className="text-lg font-bold tracking-tight text-ink">No jars yet</p>
          <p className="max-w-md text-sm text-ink/70">
            Jars set money aside for a goal. It stays in your accounts.
          </p>
          <button
            type="button"
            onClick={() => {
              setPinMessage(null)
              setEditingJar(null)
              setEditorOpen(true)
            }}
            className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Create your first jar
          </button>
        </div>
      )}

      {archivedJars.length > 0 ? (
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="min-h-[44px] rounded-full bg-mist px-4 text-xs font-semibold text-ink/75 transition-colors hover:bg-blush hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {showArchived
              ? `Hide archived (${archivedJars.length})`
              : `Show archived (${archivedJars.length})`}
          </button>

          {showArchived ? (
            <div className="space-y-2">
              {archivedJars.map((jar) => (
                <div
                  key={jar.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-mist px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {jar.emoji} {jar.name}
                    </p>
                    <p className="text-xs text-ink/60 tabular-nums">
                      Saved {formatPeso(jarSaved(jar, entries))} / {formatPeso(jar.target)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUnarchiveJar(jar)}
                    className="min-h-[44px] shrink-0 rounded-full bg-white px-4 text-xs font-semibold text-ink ring-1 ring-ink/10 transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    Unarchive
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <JarEditor
        open={editorOpen}
        jar={editingJar}
        onClose={() => {
          setEditorOpen(false)
          setEditingJar(null)
        }}
        onSave={handleSaveJar}
        onArchive={handleArchiveJar}
      />

      <Sheet
        open={jarMove !== null}
        onClose={() => setJarMove(null)}
        title={
          jarMove
            ? jarMove.mode === 'add'
              ? `Add to ${jarMove.jar.name}`
              : `Withdraw from ${jarMove.jar.name}`
            : ''
        }
      >
        {jarMove ? (
          <JarMoveForm
            key={`${jarMove.mode}-${jarMove.jar.id}`}
            jar={jarMove.jar}
            mode={jarMove.mode}
            saved={moveJarSaved}
            onClose={() => setJarMove(null)}
            onCompleted={(entryId, message) => {
              setJarMove(null)
              setUndoState({ entryId, message })
            }}
          />
        ) : null}
      </Sheet>

      <UndoBar
        open={undoState !== null}
        message={undoState?.message ?? ''}
        onUndo={handleUndo}
        onDismiss={dismissUndo}
      />
    </section>
  )
}
