const NUMERIC_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)$/

/**
 * Parse a peso input (string or number) into non-negative integer centavos.
 * Rejects NaN, Infinity, malformed strings, and negative values.
 */
export function toCentavos(pesos: string | number): number {
  let numericValue: number

  if (typeof pesos === 'string') {
    const cleaned = pesos.trim().replace(/^₱\s*/, '').replace(/,/g, '')
    if (cleaned.length === 0 || !NUMERIC_PATTERN.test(cleaned)) {
      throw new Error(`Invalid peso amount: "${pesos}"`)
    }
    numericValue = Number(cleaned)
  } else if (typeof pesos === 'number') {
    numericValue = pesos
  } else {
    throw new Error('Invalid peso amount')
  }

  if (!Number.isFinite(numericValue) || numericValue < 0) {
    throw new Error(`Invalid peso amount: ${String(pesos)}`)
  }

  const rawText = String(numericValue)
  const centavos = rawText.includes('e')
    ? Math.round(numericValue * 100)
    : Math.round(Number(`${rawText}e2`))

  if (!Number.isSafeInteger(centavos)) {
    throw new Error(`Peso amount out of safe integer range: ${String(pesos)}`)
  }

  return centavos === 0 ? 0 : centavos
}

/**
 * Split integer centavos into formatted whole-peso and decimal parts for large-number display.
 */
export function splitPeso(centavos: number): { whole: string; cents: string } {
  if (!Number.isFinite(centavos)) {
    throw new Error(`Invalid centavos: ${String(centavos)}`)
  }

  const rounded = Math.round(centavos)
  const negative = rounded < 0
  const abs = Math.abs(rounded)
  const wholeNum = Math.floor(abs / 100)
  const centsNum = abs % 100
  const formattedWhole = wholeNum.toLocaleString('en-US')

  return {
    whole: `${negative ? '-' : ''}₱${formattedWhole}`,
    cents: `.${String(centsNum).padStart(2, '0')}`,
  }
}

/**
 * Format integer centavos as a peso string, e.g. 123450 -> "₱1,234.50".
 */
export function formatPeso(centavos: number): string {
  const { whole, cents } = splitPeso(centavos)
  return `${whole}${cents}`
}
