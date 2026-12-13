import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { BigAmount } from './components/BigAmount'
import { UndoBar } from './components/UndoBar'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('App shell', () => {
  test('renders the 4 primary navigation links inside MemoryRouter', () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Activity' })).toHaveAttribute('href', '/activity')
    expect(screen.getByRole('link', { name: 'Jars' })).toHaveAttribute('href', '/jars')
    expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute('href', '/insights')
  })

  test('clicking + opens the quick-add sheet with Expense and closes on Escape or backdrop', () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Expense/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Transfer/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Income/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Jar entry/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Adjustment/i })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('sheet-backdrop'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('hides bottom navigation on /setup and /checkin', () => {
    render(
      <MemoryRouter initialEntries={['/setup']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Setup' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()

    cleanup()

    render(
      <MemoryRouter initialEntries={['/checkin']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Check-in' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})

describe('Shared UI components', () => {
  test('BigAmount splits whole pesos in ink and cents in pink', () => {
    render(<BigAmount centavos={2529150} />)

    expect(screen.getByText(/25,291/)).toHaveClass('text-ink')
    expect(screen.getByText('.50')).toHaveClass('text-pink')
  })

  test('UndoBar invokes callbacks and auto-dismisses after 5s', () => {
    vi.useFakeTimers()
    const onUndo = vi.fn()
    const onEdit = vi.fn()
    const onDismiss = vi.fn()

    render(
      <UndoBar
        open
        message="Saved expense"
        onUndo={onUndo}
        onEdit={onEdit}
        onDismiss={onDismiss}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(5000)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
