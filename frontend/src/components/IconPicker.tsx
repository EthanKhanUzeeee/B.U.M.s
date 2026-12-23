import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { BaseIcon, PlusIcon } from './Icons'
import { ItemIcon } from './ItemIcon'
import {
  DEFAULT_ICON_KEYS,
  ICON_KEYS,
  ICON_NAMES,
  resolveIconKey,
  type IconKey,
} from './item-icons'

type IconPickerProps = {
  label: string
  value: string | undefined
  onChange: (key: IconKey) => void
  options?: readonly IconKey[]
  /** Adds a "+" tile that reveals every other icon. */
  expandable?: boolean
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

export function IconPicker({
  label,
  value,
  onChange,
  options = DEFAULT_ICON_KEYS,
  expandable = false,
}: IconPickerProps) {
  const [expanded, setExpanded] = useState(false)
  const labelId = useId()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const selected = resolveIconKey(value)
  const base = expanded ? [...new Set([...options, ...ICON_KEYS])] : options
  const keys = base.includes(selected) ? base : [selected, ...base]

  function handleKeyDown(event: KeyboardEvent, index: number) {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const nextKey = keys[(index + step + keys.length) % keys.length]
    onChange(nextKey)
    // The list can shift when an extra first option drops out, so focus by key after that.
    const nextKeys = base.includes(nextKey) ? base : keys
    buttons.current[nextKeys.indexOf(nextKey)]?.focus()
  }

  return (
    <div>
      <span id={labelId} className="font-mono text-xs tracking-[0.08em] text-fg/60 uppercase">
        {label}
      </span>
      <div className="mt-2 flex flex-wrap gap-2">
        <div role="radiogroup" aria-labelledby={labelId} className="contents">
          {keys.map((key, index) => {
            const checked = key === selected
            return (
              <button
                // Keyed by position so the focused button survives when the extra option drops out.
                key={index}
                ref={(node) => {
                  buttons.current[index] = node
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={ICON_NAMES[key]}
                tabIndex={checked ? 0 : -1}
                onClick={() => onChange(key)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={`flex h-11 w-11 items-center justify-center rounded-xl transition duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink active:scale-[0.98] motion-reduce:transition-none ${
                  checked
                    ? 'bg-fg text-canvas hover:bg-fg/90'
                    : 'border border-fg/10 bg-tile text-fg hover:bg-fg/10'
                }`}
              >
                <ItemIcon value={key} />
              </button>
            )
          })}
        </div>
        {expandable && (
          <button
            type="button"
            aria-label={expanded ? 'Fewer icons' : 'More icons'}
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-fg/10 text-fg/60 transition duration-150 ease-out hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink active:scale-[0.98] motion-reduce:transition-none"
          >
            {expanded ? (
              <BaseIcon className="h-5 w-5">
                <path d="M5 12h14" />
              </BaseIcon>
            ) : (
              <PlusIcon className="h-5 w-5" strokeWidth={1.5} />
            )}
          </button>
        )}
      </div>
    </div>
  )
}
