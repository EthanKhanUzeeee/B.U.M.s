import { describe, expect, test } from 'vitest'

const sources = import.meta.glob<string>(
  ['./**/*.{ts,tsx,css}', '!./**/*.test.{ts,tsx}', '!./components/item-icons.tsx'],
  { query: '?raw', import: 'default', eager: true },
)

describe('no emoji in app source', () => {
  test('only the legacy lookup in components/item-icons.tsx may hold emoji', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    const offenders = Object.entries(sources).flatMap(([file, text]) =>
      text
        .split('\n')
        .flatMap((line, index) =>
          /\p{Extended_Pictographic}/u.test(line) ? [`${file}:${index + 1} ${line.trim()}`] : [],
        ),
    )
    expect(offenders).toEqual([])
  })
})
