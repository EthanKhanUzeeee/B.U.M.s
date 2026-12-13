import { useState, type FormEvent } from 'react'
import { toCentavos } from '../data/money'
import type { Jar } from '../data/types'
import { Sheet } from './Sheet'

export interface JarEditorValues {
  name: string
  emoji: string
  target: number
  deadline: string | null
}

export interface JarEditorProps {
  open: boolean
  jar: Jar | null
  onClose: () => void
  onSave: (values: JarEditorValues) => Promise<void> | void
  onArchive?: (jar: Jar) => Promise<void> | void
}

const JAR_EMOJI_CHOICES = ['🫙', '✈️', '📱', '🏠', '🎓', '🎁', '🚨', '🏖️'] as const
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function formatCentavosInput(centavos: number): string {
  if (centavos <= 0) return ''
  return centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2)
}

function parseTargetInput(raw: string): number | null {
  try {
    const centavos = toCentavos(raw)
    return centavos > 0 ? centavos : null
  } catch {
    return null
  }
}

interface JarEditorFormProps {
  jar: Jar | null
  onClose: () => void
  onSave: (values: JarEditorValues) => Promise<void> | void
  onArchive?: (jar: Jar) => Promise<void> | void
}

function JarEditorForm({ jar, onClose, onSave, onArchive }: JarEditorFormProps) {
  const [name, setName] = useState(() => jar?.name ?? '')
  const [emoji, setEmoji] = useState(() => jar?.emoji ?? '🫙')
  const [targetText, setTargetText] = useState(() =>
    jar ? formatCentavosInput(jar.target) : '',
  )
  const [deadline, setDeadline] = useState(() => jar?.deadline ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Jar name is required.')
      return
    }

    const targetCentavos = parseTargetInput(targetText)
    if (targetCentavos === null) {
      setError('Enter a target amount greater than ₱0.')
      return
    }

    const trimmedDeadline = deadline.trim()
    if (trimmedDeadline && !DATE_PATTERN.test(trimmedDeadline)) {
      setError('Enter a valid deadline date (YYYY-MM-DD).')
      return
    }

    setError(null)
    setSaving(true)
    try {
      await onSave({
        name: trimmedName,
        emoji: emoji.trim() || '🫙',
        target: targetCentavos,
        deadline: trimmedDeadline || null,
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleArchive() {
    if (!jar || !onArchive || saving) return
    setError(null)
    setSaving(true)
    try {
      await onArchive(jar)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div className="space-y-1.5">
          <label htmlFor="jar-editor-name" className="block text-xs font-medium text-ink/70">
            Jar name
          </label>
          <input
            id="jar-editor-name"
            type="text"
            placeholder="e.g. Emergency, Japan Trip"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink placeholder:text-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="jar-editor-emoji" className="block text-xs font-medium text-ink/70">
            Emoji
          </label>
          <input
            id="jar-editor-emoji"
            type="text"
            value={emoji}
            onChange={(event) => setEmoji(event.target.value)}
            className="min-h-[44px] w-16 rounded-2xl border border-ink/10 bg-mist px-2 text-center text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Jar emoji presets">
        {JAR_EMOJI_CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-label={`Choose ${choice}`}
            onClick={() => setEmoji(choice)}
            className={`flex h-11 w-11 items-center justify-center rounded-full text-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              emoji === choice
                ? 'bg-ink text-white'
                : 'bg-mist ring-1 ring-ink/10 hover:bg-blush'
            }`}
          >
            {choice}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="jar-editor-target" className="block text-xs font-medium text-ink/70">
            Target (₱)
          </label>
          <input
            id="jar-editor-target"
            type="text"
            inputMode="decimal"
            placeholder="5000"
            value={targetText}
            onChange={(event) => setTargetText(event.target.value)}
            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink tabular-nums placeholder:text-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="jar-editor-deadline" className="block text-xs font-medium text-ink/70">
            Deadline (optional)
          </label>
          <input
            id="jar-editor-deadline"
            type="date"
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-mist px-4 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-2.5 text-sm font-medium text-plum">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] w-full rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {saving ? 'Saving...' : 'Save jar'}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] flex-1 rounded-full bg-mist px-4 text-sm font-semibold text-ink transition-colors hover:bg-ink/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Cancel
          </button>

          {jar && onArchive ? (
            <button
              type="button"
              onClick={handleArchive}
              disabled={saving}
              className="min-h-[44px] flex-1 rounded-full border border-ink/15 bg-white px-4 text-sm font-semibold text-plum transition-colors hover:bg-blush disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Archive jar
            </button>
          ) : null}
        </div>
      </div>
    </form>
  )
}

/** Bottom-sheet editor for creating, editing, or archiving a savings jar. */
export function JarEditor({ open, jar, onClose, onSave, onArchive }: JarEditorProps) {
  return (
    <Sheet open={open} onClose={onClose} title={jar ? 'Edit jar' : 'New jar'}>
      <JarEditorForm
        key={jar?.id ?? 'new'}
        jar={jar}
        onClose={onClose}
        onSave={onSave}
        onArchive={onArchive}
      />
    </Sheet>
  )
}
