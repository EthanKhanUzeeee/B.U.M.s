import { useId, useRef, type KeyboardEvent } from 'react'
import { ItemIcon } from './ItemIcon'
import { ICON_KEYS, ICON_NAMES, resolveIconKey, type IconKey } from './item-icons'

type IconPickerProps = {
  label: string
  value: string | undefined
  onChange: (key: IconKey) => void
  options?: readonly IconKey[]
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

export function IconPicker({ label, value, onChange, options = ICON_KEYS }: IconPickerProps) {
  const labelId = useId()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const selected = resolveIconKey(value)
  const keys = options.includes(selected) ? options : [selected, ...options]

  function handleKeyDown(event: KeyboardEvent, index: number) {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const nextKey = keys[(index + step + keys.length) % keys.length]
    onChange(nextKey)
    // The list can shift when an extra first option drops out, so focus by key after that.
    const nextKeys = options.includes(nextKey) ? options : keys
    buttons.current[nextKeys.indexOf(nextKey)]?.focus()
  }

  return (
    <div>
      <span id={labelId} className="font-mono text-xs tracking-[0.08em] text-fg/60 uppercase">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-2 flex flex-wrap gap-2">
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
    </div>
  )
}
