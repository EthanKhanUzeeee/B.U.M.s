import { expect, test } from 'vitest'
import { amountHighlight, amountTone } from './amount-tone'

test.each([
  ['+₱500.00', 'text-ok', 'from-ok/15'],
  ['-₱75.00', 'text-bad-bright', 'from-bad/15'],
  ['−₱75.00', 'text-bad-bright', 'from-bad/15'],
])('%s uses %s on a %s row', (amount, tone, highlight) => {
  expect(amountTone(amount)).toBe(tone)
  expect(amountHighlight(amount)).toContain(highlight)
})

test('an unsigned amount stays plain', () => {
  expect(amountTone('₱200.00')).toBe('text-fg')
  expect(amountHighlight('₱200.00')).toBe('')
})
