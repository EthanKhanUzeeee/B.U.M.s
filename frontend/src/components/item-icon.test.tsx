import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { IconPicker } from './IconPicker'
import { ItemIcon } from './ItemIcon'
import {
  DEFAULT_ICON_KEYS,
  ICON_KEYS,
  LEGACY_EMOJI,
  resolveIconKey,
  type IconKey,
} from './item-icons'

afterEach(() => {
  cleanup()
})

function Harness({ initial, options }: { initial: string; options?: IconKey[] }) {
  const [value, setValue] = useState(initial)
  return <IconPicker label="Icon" value={value} onChange={setValue} options={options} />
}

const radio = (name: string) => screen.getByRole('radio', { name })

describe('ItemIcon', () => {
  test.each(ICON_KEYS)('%s renders a decorative svg', (key) => {
    const { container } = render(<ItemIcon value={key} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('aria-hidden')).toBe('true')
    expect(svg?.getAttribute('class')).toBe('h-5 w-5')
    expect(svg?.childElementCount).toBeGreaterThan(0)
    expect(resolveIconKey(key)).toBe(key)
  })

  test.each(Object.entries(LEGACY_EMOJI))('%s maps to %s with and without U+FE0F', (emoji, key) => {
    expect(resolveIconKey(emoji)).toBe(key)
    expect(resolveIconKey(`${emoji}\uFE0F`)).toBe(key)
  })

  test.each(['🦄', '', 'nope', 'toString', undefined])('%s falls back to tag', (value) => {
    expect(resolveIconKey(value)).toBe('tag')
    const { container } = render(<ItemIcon value={value} />)
    expect(container.querySelector('svg')?.getAttribute('data-icon')).toBe('tag')
    expect(container.textContent).toBe('')
  })
})

describe('IconPicker', () => {
  test('selects by click', () => {
    render(<Harness initial="🧋" />)
    expect(screen.getByRole('radiogroup', { name: 'Icon' })).toBeTruthy()
    expect(radio('Milk tea').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(radio('Plane'))
    expect(radio('Plane').getAttribute('aria-checked')).toBe('true')
    expect(radio('Milk tea').getAttribute('aria-checked')).toBe('false')
  })

  test('moves selection and focus with arrow keys, wrapping', () => {
    render(<Harness initial="lunch" options={['lunch', 'bus', 'coffee']} />)
    fireEvent.keyDown(radio('Lunch'), { key: 'ArrowRight' })
    expect(radio('Bus').getAttribute('aria-checked')).toBe('true')
    expect(radio('Bus').tabIndex).toBe(0)
    expect(radio('Lunch').tabIndex).toBe(-1)
    expect(document.activeElement).toBe(radio('Bus'))
    fireEvent.keyDown(radio('Bus'), { key: 'ArrowLeft' })
    fireEvent.keyDown(radio('Lunch'), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(radio('Coffee'))
  })

  test('shows a value outside options first and keeps focus when it drops out', () => {
    render(<Harness initial="plane" options={['lunch', 'bus']} />)
    expect(screen.getAllByRole('radio')[0]).toBe(radio('Plane'))
    fireEvent.keyDown(radio('Plane'), { key: 'ArrowRight' })
    expect(screen.queryByRole('radio', { name: 'Plane' })).toBeNull()
    expect(document.activeElement).toBe(radio('Lunch'))
  })
})

describe('expandable IconPicker', () => {
  const jarOptions: IconKey[] = [
    'jar',
    'plane',
    'phone',
    'home',
    'graduation',
    'gift',
    'alert',
    'beach',
  ]
  const count = () => screen.getAllByRole('radio').length
  const more = () => screen.getByRole('button', { name: 'More icons' })
  const fewer = () => screen.getByRole('button', { name: 'Fewer icons' })

  function Expandable({ onSubmit }: { onSubmit?: () => void }) {
    const [value, setValue] = useState('jar')
    return (
      <form onSubmit={onSubmit}>
        <IconPicker
          label="Icon"
          value={value}
          onChange={setValue}
          options={jarOptions}
          expandable
        />
      </form>
    )
  }

  test('starts collapsed with the options and a tile outside the radios', () => {
    render(<Expandable />)
    expect(count()).toBe(8)
    expect(more().getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('radiogroup').contains(more())).toBe(false)
  })

  test('expands to every icon without duplicates and collapses again', () => {
    render(<Expandable />)
    fireEvent.click(more())
    expect(count()).toBe(52)
    expect(
      new Set(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).size,
    ).toBe(52)
    expect(fewer().getAttribute('aria-expanded')).toBe('true')
    expect(radio('Jar').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(fewer())
    expect(count()).toBe(8)
    expect(radio('Jar').getAttribute('aria-checked')).toBe('true')
  })

  test('keeps a newly chosen icon visible and selected after collapsing', () => {
    render(<Expandable />)
    fireEvent.click(more())
    fireEvent.click(radio('Car'))
    fireEvent.click(fewer())
    expect(count()).toBe(9)
    expect(screen.getAllByRole('radio')[0]).toBe(radio('Car'))
    expect(radio('Car').getAttribute('aria-checked')).toBe('true')
  })

  test('arrow keys move through the expanded icons and keep focus', () => {
    render(<Expandable />)
    fireEvent.click(more())
    fireEvent.keyDown(radio('Jar'), { key: 'ArrowLeft' })
    expect(radio('Cake').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('Cake'))
  })

  test('the tile never submits the form', () => {
    const onSubmit = vi.fn()
    render(<Expandable onSubmit={onSubmit} />)
    fireEvent.click(more())
    fireEvent.click(fewer())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('the default picker still shows 28 icons and no tile', () => {
    render(<Harness initial="lunch" />)
    expect(DEFAULT_ICON_KEYS).toHaveLength(28)
    expect(count()).toBe(28)
    expect(screen.queryByRole('button', { name: 'More icons' })).toBeNull()
  })
})
