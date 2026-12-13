import { describe, expect, test } from 'vitest'
import { formatPeso, splitPeso, toCentavos } from './money'

describe('toCentavos', () => {
  test('parses integer and decimal numbers into integer centavos', () => {
    expect(toCentavos(0)).toBe(0)
    expect(toCentavos(-0)).toBe(0)
    expect(toCentavos(75)).toBe(7500)
    expect(toCentavos(75.5)).toBe(7550)
    expect(toCentavos(1234.56)).toBe(123456)
  })

  test('rounds fractional centavos accurately', () => {
    expect(toCentavos(75.505)).toBe(7551)
    expect(toCentavos(1.005)).toBe(101)
    expect(toCentavos(19.99)).toBe(1999)
    expect(toCentavos(12.344)).toBe(1234)
  })

  test('parses formatted peso strings', () => {
    expect(toCentavos('75')).toBe(7500)
    expect(toCentavos('75.50')).toBe(7550)
    expect(toCentavos('1,234.50')).toBe(123450)
    expect(toCentavos('₱1,234.50')).toBe(123450)
    expect(toCentavos('  ₱ 0.05  ')).toBe(5)
    expect(toCentavos('.5')).toBe(50)
  })

  test('rejects NaN, Infinity, negative numbers, and malformed strings', () => {
    expect(() => toCentavos(Number.NaN)).toThrow()
    expect(() => toCentavos(Number.POSITIVE_INFINITY)).toThrow()
    expect(() => toCentavos(Number.NEGATIVE_INFINITY)).toThrow()
    expect(() => toCentavos(-1)).toThrow()
    expect(() => toCentavos(-0.01)).toThrow()
    expect(() => toCentavos('')).toThrow()
    expect(() => toCentavos('   ')).toThrow()
    expect(() => toCentavos('abc')).toThrow()
    expect(() => toCentavos('-50')).toThrow()
    expect(() => toCentavos('12.34.56')).toThrow()
    expect(() => toCentavos('₱')).toThrow()
  })
})

describe('formatPeso and splitPeso', () => {
  test('formats positive amounts with peso sign, commas, and two decimals', () => {
    expect(formatPeso(123450)).toBe('₱1,234.50')
    expect(splitPeso(123450)).toEqual({ whole: '₱1,234', cents: '.50' })
  })

  test('formats zero and single-digit centavos', () => {
    expect(formatPeso(0)).toBe('₱0.00')
    expect(splitPeso(0)).toEqual({ whole: '₱0', cents: '.00' })
    expect(formatPeso(5)).toBe('₱0.05')
    expect(splitPeso(5)).toEqual({ whole: '₱0', cents: '.05' })
  })

  test('formats negative amounts cleanly', () => {
    expect(formatPeso(-123450)).toBe('-₱1,234.50')
    expect(splitPeso(-123450)).toEqual({ whole: '-₱1,234', cents: '.50' })
  })
})
