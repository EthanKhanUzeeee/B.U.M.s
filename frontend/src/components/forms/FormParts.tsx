import type { ReactNode } from 'react'

export interface AmountInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  error?: string | null
  placeholder?: string
  autoFocus?: boolean
}

/** Peso amount input with currency prefix and accessible inline validation error. */
export function AmountInput({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  placeholder = '0.00',
  autoFocus = false,
}: AmountInputProps) {
  const errorId = `${id}-error`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-semibold text-ink/50"
        >
          ₱
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`min-h-[48px] w-full rounded-2xl border bg-mist pr-4 pl-9 text-lg font-semibold tracking-tight text-ink tabular-nums placeholder:text-ink/35 focus:bg-white focus:outline-2 focus:outline-offset-0 focus:outline-ink ${
            error ? 'border-plum/60' : 'border-ink/10'
          }`}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-plum">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  error?: string | null
  hint?: string | null
}

/** Accessible labeled select input styled to match the rounded sheet surface. */
export function SelectField({
  id,
  label,
  value,
  onChange,
  children,
  error,
  hint,
}: SelectFieldProps) {
  const errorId = `${id}-error`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`min-h-[48px] w-full rounded-2xl border bg-mist px-3.5 text-base font-medium text-ink focus:bg-white focus:outline-2 focus:outline-offset-0 focus:outline-ink ${
          error ? 'border-plum/60' : 'border-ink/10'
        }`}
      >
        {children}
      </select>
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-plum">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink/55">{hint}</p>
      ) : null}
    </div>
  )
}

export interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  error?: string | null
}

/** Labeled single-line text input for notes and withdrawal reasons. */
export function TextField({
  id,
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  error,
}: TextFieldProps) {
  const errorId = `${id}-error`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`min-h-[48px] w-full rounded-2xl border bg-mist px-4 text-base text-ink placeholder:text-ink/40 focus:bg-white focus:outline-2 focus:outline-offset-0 focus:outline-ink ${
          error ? 'border-plum/60' : 'border-ink/10'
        }`}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-plum">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export interface FormSubmitButtonProps {
  label: string
  disabled: boolean
  submitting: boolean
}

/** Full-width pill Save button disabled until validation passes. */
export function FormSubmitButton({ label, disabled, submitting }: FormSubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={disabled || submitting}
      className={`min-h-[48px] w-full rounded-full px-5 text-base font-semibold tracking-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        disabled || submitting
          ? 'cursor-not-allowed bg-ink/15 text-ink/40'
          : 'bg-ink text-white hover:bg-ink/90 active:scale-[0.99]'
      }`}
    >
      {submitting ? 'Saving...' : label}
    </button>
  )
}
