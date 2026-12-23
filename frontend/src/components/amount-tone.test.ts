import { expect, test } from 'vitest'
import { amountTone } from './amount-tone'

test.each([
  ['+₱500.00', 'text-ok'],
  ['-₱75.00', 'text-bad'],
  ['−₱75.00', 'text-bad'],
  ['₱200.00', 'text-fg'],
])('%s uses %s', (amount, tone) => {
  expect(amountTone(amount)).toBe(tone)
})
