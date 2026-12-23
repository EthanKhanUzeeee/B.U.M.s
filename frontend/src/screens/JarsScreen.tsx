import { useCallback, useState, type FormEvent } from 'react'
import { BigAmount } from '../components/BigAmount'
import { ItemIcon } from '../components/ItemIcon'
import { JarEditor, type JarEditorValues } from '../components/JarEditor'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { UndoBar } from '../components/UndoBar'
import { freeToSpend, jarSaved, totalBalance } from '../data/ledger'
import { formatPeso, splitPeso, toCentavos } from '../data/money'
import { addEntry, upsert, voidEntry } from '../data/repo'
import type { Jar } from '../data/types'
import { useAccounts, useEntries, useJars } from '../hooks/useLiveData'

const PIN_SLOTS = [1, 2, 3] as const
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const BUTTON_BASE =
  'min-h-[44px] rounded-[12px] px-3 text-sm transition duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2'

// Blocks cycle pink -> grey -> canvas; on pink the progress fill is ink, never pink-on-pink.
const BLOCK_TONES = [
  {
    block: 'bg-pink text-fg',
    muted: 'text-fg/70',
    track: 'bg-block-ink/20',
    fill: 'bg-block-ink',
    primaryBtn: 'bg-fg text-block-ink hover:opacity-90',
    softBtn: 'bg-block-ink/20 text-fg hover:bg-block-ink/30',
    ghostBtn: 'text-fg hover:bg-block-ink/20',
    focus: 'focus-visible:outline-fg',
  },
  {
    block: 'bg-block text-block-ink',
    muted: 'text-block-ink/60',
    track: 'bg-block-ink/10',
    fill: 'bg-pink',
    primaryBtn: 'bg-block-ink text-fg hover:opacity-90',
    softBtn: 'bg-block-ink/10 text-block-ink hover:bg-block-ink/20',
    ghostBtn: 'text-block-ink hover:bg-block-ink/10',
    focus: 'focus-visible:outline-pink',
  },
  {
    block: 'border border-fg/10 bg-canvas text-fg',
    muted: 'text-fg/60',
    track: 'bg-fg/10',
    fill: 'bg-pink',
    primaryBtn: 'bg-fg text-block-ink hover:opacity-90',
    softBtn: 'bg-raised text-fg hover:bg-fg/10',
    ghostBtn: 'text-fg hover:bg-raised',
    focus: 'focus-visible:outline-pink',
  },
] as const

type JarMoveMode = 'add' | 'withdraw'

interface JarMoveState {
  jar: Jar
  mode: JarMoveMode
}

type UndoState =
  | { kind: 'entry'; entryId: string; message: string }
  | { kind: 'jar'; previous: Jar; message: string }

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
      <div className="flex items-center justify-between border-b border-fg/10 pb-3">
        <span className="flex items-center gap-2 text-sm text-fg">
          <ItemIcon value={jar.emoji} className="h-5 w-5 shrink-0" />
          {jar.name}
        </span>
        <span className="font-mono text-sm text-fg/60 tabular-nums">
          Saved {formatPeso(saved)} / {formatPeso(jar.target)}
        </span>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="jar-move-amount"
          className="block font-mono text-xs uppercase tracking-[0.08em] text-fg/60"
        >
          Amount (₱)
        </label>
        <input
          id="jar-move-amount"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          className="min-h-[44px] w-full rounded-[12px] border border-fg/10 bg-canvas px-4 text-base text-fg tabular-nums placeholder:text-fg/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        />
      </div>

      {isWithdraw ? (
        <div className="space-y-2">
          <label
            htmlFor="jar-move-reason"
            className="block font-mono text-xs uppercase tracking-[0.08em] text-fg/60"
          >
            Reason
          </label>
          <input
            id="jar-move-reason"
            type="text"
            placeholder="One-line reason for withdrawing"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-[44px] w-full rounded-[12px] border border-fg/10 bg-canvas px-4 text-base text-fg placeholder:text-fg/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-fg">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-bad" />
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-raised px-4 text-sm text-fg transition duration-150 hover:bg-fg/10 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-pink px-4 text-sm text-fg transition duration-150 hover:opacity-90 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          {saving ? 'Saving...' : isWithdraw ? 'Withdraw' : 'Add to jar'}
        </button>
      </div>
    </form>
  )
}

interface DeleteJarFormProps {
  jar: Jar
  saved: number
  onClose: () => void
  onDeleted: (previous: Jar) => void
}

function DeleteJarForm({ jar, saved, onClose, onDeleted }: DeleteJarFormProps) {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleDelete() {
    if (saving) return
    setError(null)
    setSaving(true)
    try {
      await upsert('jars', { ...jar, archived: true, pinOrder: null, deleted: true })
      onDeleted(jar)
    } catch {
      setError('Could not delete the jar. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-sm text-fg">
        {!jar.archived && saved > 0 ? (
          <p>{formatPeso(saved)} goes back to Free to spend. It never left your accounts.</p>
        ) : null}
        <p>Past entries stay in Activity.</p>
      </div>

      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-fg">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-bad" />
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-raised px-4 text-sm text-fg transition duration-150 hover:bg-fg/10 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={saving}
          className="min-h-[44px] flex-1 rounded-[12px] bg-bad px-4 text-sm text-canvas transition duration-150 hover:opacity-90 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
        >
          Delete jar
        </button>
      </div>
    </div>
  )
}

/** Savings jars screen for creating, pinning, funding, withdrawing from, and deleting goal jars. */
export function JarsScreen() {
  const accounts = useAccounts()
  const jars = useJars()
  const entries = useEntries()

  const activeJars = sortActiveJars(jars.filter((jar) => !jar.archived))
  const archivedJars = jars.filter((jar) => jar.archived && jar.deleted !== true)

  const totalCentavos = totalBalance(accounts, entries)
  const freeCentavos = freeToSpend(accounts, jars, entries)
  const reservedCentavos = totalCentavos - freeCentavos

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingJar, setEditingJar] = useState<Jar | null>(null)
  const [jarMove, setJarMove] = useState<JarMoveState | null>(null)
  const [pinMessage, setPinMessage] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [undoState, setUndoState] = useState<UndoState | null>(null)
  const [deletingJar, setDeletingJar] = useState<Jar | null>(null)

  const dismissUndo = useCallback(() => {
    setUndoState(null)
  }, [setUndoState])

  async function handleUndo() {
    if (!undoState) return
    setUndoState(null)
    if (undoState.kind === 'entry') {
      await voidEntry(undoState.entryId)
      return
    }

    const { previous } = undoState
    // The pin only comes back if no other jar took the slot in the meantime.
    const slotTaken = activeJars.some(
      (jar) => jar.id !== previous.id && jar.pinOrder === previous.pinOrder,
    )
    await upsert('jars', {
      ...previous,
      pinOrder: slotTaken ? null : previous.pinOrder,
      deleted: false,
    })
  }

  function askDeleteJar(jar: Jar) {
    setPinMessage(null)
    setEditorOpen(false)
    setEditingJar(null)
    setDeletingJar(jar)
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

  // Prefer the live row so a sync that lands while the sheet is open is not overwritten.
  const jarToDelete = deletingJar
    ? (jars.find((jar) => jar.id === deletingJar.id) ?? deletingJar)
    : null

  const totalSavedCentavos = activeJars.reduce((sum, jar) => sum + jarSaved(jar, entries), 0)

  function openNewJar() {
    setPinMessage(null)
    setEditingJar(null)
    setEditorOpen(true)
  }

  return (
    <section className="space-y-8">
      <div className="space-y-4">
        <ScreenHeader
          label="Saving for"
          title="Jars"
          rightSlot={
            <button
              type="button"
              onClick={openNewJar}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-pink px-4 text-sm text-fg transition duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
            >
              + New jar
            </button>
          }
        />

        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-fg/60">Total saved</p>
          <BigAmount
            centavos={totalSavedCentavos}
            size="xl"
            className="text-[56px]! lg:text-[72px]!"
          />
        </div>

        <p data-testid="jars-summary" className="text-sm text-fg/60 tabular-nums">
          Reserved {formatPeso(reservedCentavos)} · Free to spend {formatPeso(freeCentavos)}
        </p>
      </div>

      {pinMessage ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-fg">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-warn" />
          {pinMessage}
        </p>
      ) : null}

      {activeJars.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          {activeJars.map((jar, index) => {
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
            const tone = BLOCK_TONES[index % BLOCK_TONES.length]

            return (
              <article
                key={jar.id}
                data-testid={`jar-card-${jar.id}`}
                className={`relative overflow-hidden rounded-[20px] p-4 ${tone.block}`}
              >
                {index === 0 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 top-0 h-16 w-16 bg-[repeating-linear-gradient(135deg,rgb(17_17_17/0.35)_0_4px,transparent_4px_8px)]"
                  />
                ) : null}

                <div className="space-y-3">
                  <p
                    className={`flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] ${tone.muted}`}
                  >
                    <ItemIcon value={jar.emoji} className="h-5 w-5 shrink-0" />
                    <span className="truncate">{jar.name}</span>
                  </p>

                  <p className="tabular-nums">
                    <span className="text-[32px] font-bold leading-none tracking-[-0.03em]">
                      {formatPeso(saved)}
                    </span>{' '}
                    <span className={`text-sm ${tone.muted}`}>/ {formatPeso(jar.target)}</span>
                  </p>

                  <div className="space-y-2">
                    <div
                      className={`flex items-center justify-between gap-2 font-mono text-xs uppercase tracking-[0.08em] ${tone.muted}`}
                    >
                      <span>{progressPct}% saved</span>
                      {reached ? <span>Reached</span> : null}
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${jar.name} progress`}
                      aria-valuenow={progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className={`h-2 w-full overflow-hidden rounded-full ${tone.track}`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-200 ease-out ${tone.fill}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {jar.deadline && weeklyCentavos !== null ? (
                    <p className={`text-xs tabular-nums ${tone.muted}`}>
                      Deadline {jar.deadline} · Suggested {formatWholePeso(weeklyCentavos)}/week
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1 pt-2">
                    <button
                      type="button"
                      onClick={() => setJarMove({ jar, mode: 'add' })}
                      className={`${BUTTON_BASE} ${tone.primaryBtn} ${tone.focus}`}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setJarMove({ jar, mode: 'withdraw' })}
                      className={`${BUTTON_BASE} ${tone.softBtn} ${tone.focus}`}
                    >
                      Withdraw
                    </button>
                    <button
                      type="button"
                      aria-pressed={isPinned}
                      onClick={() => handleTogglePin(jar)}
                      className={`${BUTTON_BASE} ${tone.softBtn} ${tone.focus} ${
                        isPinned ? 'underline underline-offset-4' : ''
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
                      className={`${BUTTON_BASE} ml-auto ${tone.ghostBtn} ${tone.focus}`}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-[20px] bg-tile p-6">
          <div aria-hidden="true" className="flex items-center gap-2">
            <span className="h-12 w-12 rounded-full bg-block" />
            <span className="h-12 w-12 rounded-[12px] border border-fg/10" />
          </div>
          <p className="max-w-md text-base text-fg/60">
            Jars set money aside for a goal. It stays in your accounts.
          </p>
          <p className="text-xl font-medium text-fg">No jars yet</p>
          <button
            type="button"
            onClick={openNewJar}
            className="inline-flex min-h-[44px] items-center rounded-[12px] bg-pink px-4 text-sm text-fg transition duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          >
            Add jar
          </button>
        </div>
      )}

      {archivedJars.length > 0 ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="min-h-[44px] rounded-full bg-tile px-4 font-mono text-xs uppercase tracking-[0.08em] text-fg/60 transition duration-150 hover:bg-raised hover:text-fg active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
          >
            {showArchived
              ? `Hide archived (${archivedJars.length})`
              : `Show archived (${archivedJars.length})`}
          </button>

          {showArchived ? (
            <div>
              {archivedJars.map((jar) => (
                <div
                  key={jar.id}
                  className="flex min-h-[56px] items-center justify-between gap-3 border-b border-fg/10 py-2"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm text-fg">
                      <ItemIcon value={jar.emoji} className="h-5 w-5 shrink-0" />
                      <span className="truncate">{jar.name}</span>
                    </p>
                    <p className="font-mono text-xs text-fg/60 tabular-nums">
                      Saved {formatPeso(jarSaved(jar, entries))} / {formatPeso(jar.target)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleUnarchiveJar(jar)}
                      className="min-h-[44px] rounded-[12px] bg-raised px-4 text-sm text-fg transition duration-150 hover:bg-fg/10 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
                    >
                      Unarchive
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${jar.name}`}
                      onClick={() => askDeleteJar(jar)}
                      className="min-h-[44px] rounded-[12px] px-3 text-sm text-bad transition duration-150 hover:bg-bad/10 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
                    >
                      Delete
                    </button>
                  </div>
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
        onDelete={askDeleteJar}
      />

      <Sheet
        open={jarToDelete !== null}
        onClose={() => setDeletingJar(null)}
        title={jarToDelete ? `Delete ${jarToDelete.name}?` : ''}
      >
        {jarToDelete ? (
          <DeleteJarForm
            key={jarToDelete.id}
            jar={jarToDelete}
            saved={jarSaved(jarToDelete, entries)}
            onClose={() => setDeletingJar(null)}
            onDeleted={(previous) => {
              setDeletingJar(null)
              setUndoState({ kind: 'jar', previous, message: `Deleted ${previous.name}` })
            }}
          />
        ) : null}
      </Sheet>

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
              setUndoState({ kind: 'entry', entryId, message })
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
