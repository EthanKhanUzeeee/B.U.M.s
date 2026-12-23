import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { IconPicker } from './IconPicker'
import { ItemIcon } from './ItemIcon'
import { ICON_KEYS, LEGACY_EMOJI, resolveIconKey, type IconKey } from './item-icons'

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
