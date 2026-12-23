import type { Account, Category, Entry, Jar, Preset, Settings } from '../data/types'

/** Dexie store names; each one is also a tab in the "BUMs Data" sheet. */
export const SYNC_TABLES = ['accounts', 'categories', 'presets', 'jars', 'entries', 'settings'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

export interface SyncRecordMap {
  accounts: Account
  categories: Category
  presets: Preset
  jars: Jar
  entries: Entry
  settings: Settings
}

export type AnySyncRecord = SyncRecordMap[SyncTable]
/** A row as stored in the sheet: the contract columns, without the local-only `synced` flag. */
export type RemoteRecord<T extends SyncTable = SyncTable> = Omit<SyncRecordMap[T], 'synced'>

type ColumnKind =
  | 'id'
  | 'text'
  | 'textOrNull'
  | 'int'
  | 'intOrNull'
  | 'nonNegInt'
  | 'bool'
  | 'flag'
  | 'timestamp'
  | { oneOf: readonly (string | number)[]; nullable?: boolean }

interface Column {
  name: string
  kind: ColumnKind
}

const col = (name: string, kind: ColumnKind): Column => ({ name, kind })

/** Column order follows `.work/api-contract.md`; column A is always `id`. */
export const COLUMNS: Record<SyncTable, readonly Column[]> = {
  accounts: [
    col('id', 'id'),
    col('name', 'text'),
    col('kind', { oneOf: ['cash', 'bank', 'ewallet'] }),
    col('emoji', 'text'),
    col('openingBalance', 'int'),
    col('lastCheckedAt', 'textOrNull'),
    col('archived', 'bool'),
    col('updatedAt', 'timestamp'),
    // Added after the sheet shipped: stays last so existing columns do not shift.
    col('deleted', 'flag'),
  ],
  categories: [
    col('id', 'id'),
    col('name', 'text'),
    col('emoji', 'text'),
    col('kind', { oneOf: ['need', 'want'] }),
    col('archived', 'bool'),
    col('updatedAt', 'timestamp'),
  ],
  presets: [
    col('id', 'id'),
    col('name', 'text'),
    col('emoji', 'text'),
    col('categoryId', 'id'),
    col('amount', 'nonNegInt'),
    col('accountId', 'id'),
    col('useCount', 'nonNegInt'),
    col('recentEdits', 'nonNegInt'),
    col('archived', 'bool'),
    col('updatedAt', 'timestamp'),
  ],
  jars: [
    col('id', 'id'),
    col('name', 'text'),
    col('emoji', 'text'),
    col('target', 'nonNegInt'),
    col('deadline', 'textOrNull'),
    col('pinOrder', { oneOf: [1, 2, 3], nullable: true }),
    col('archived', 'bool'),
    col('updatedAt', 'timestamp'),
    // Added after the sheet shipped: stays last so existing columns do not shift.
    col('deleted', 'flag'),
  ],
  entries: [
    col('id', 'id'),
    col('type', {
      oneOf: ['expense', 'income', 'transfer', 'jar_add', 'jar_withdraw', 'adjustment'],
    }),
    col('amount', 'nonNegInt'),
    col('delta', 'intOrNull'),
    col('accountId', 'textOrNull'),
    col('toAccountId', 'textOrNull'),
    col('fee', 'nonNegInt'),
    col('categoryId', 'textOrNull'),
    col('jarId', 'textOrNull'),
    col('presetId', 'textOrNull'),
    col('note', 'text'),
    col('verdict', { oneOf: ['worth', 'regret'], nullable: true }),
    col('occurredAt', 'timestamp'),
    col('supersedes', 'textOrNull'),
    col('voided', 'bool'),
    col('updatedAt', 'timestamp'),
  ],
  settings: [
    col('id', 'id'),
    col('checkinTime', 'text'),
    col('alertThreshold', 'nonNegInt'),
    col('alertsPerDay', 'nonNegInt'),
    col('lastCheckinDate', 'textOrNull'),
    col('streak', 'nonNegInt'),
    col('setupDone', 'bool'),
    col('updatedAt', 'timestamp'),
  ],
}

export function headerRow(table: SyncTable): string[] {
  return COLUMNS[table].map((column) => column.name)
}

export type Cell = string | number | boolean

/**
 * Record → sheet cells for a RAW write: booleans as TRUE/FALSE cells, null as empty, money as
 * integers. The local-only `synced` flag is never sent.
 */
export function toCells(table: SyncTable, record: object): Cell[] {
  const source = record as Record<string, unknown>
  return COLUMNS[table].map(({ name }) => {
    const value = source[name]
    if (value === null || value === undefined) return ''
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value
    return String(value)
  })
}

const INVALID = Symbol('invalid')

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === ''
}

function parseInt32(value: unknown): number | typeof INVALID {
  if (typeof value === 'number') return Number.isInteger(value) ? value : INVALID
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim())
  return INVALID
}

function asText(value: unknown): string | typeof INVALID {
  if (typeof value === 'string') return value
  // A cell typed by hand in Sheets (e.g. a name "711") comes back as a number.
  if (typeof value === 'number') return String(value)
  return INVALID
}

function parseCell(kind: ColumnKind, value: unknown): unknown {
  if (typeof kind === 'object') {
    if (isBlank(value)) return kind.nullable ? null : INVALID
    const numeric = typeof kind.oneOf[0] === 'number'
    const candidate = numeric ? parseInt32(value) : value
    return kind.oneOf.includes(candidate as string | number) ? candidate : INVALID
  }
  switch (kind) {
    case 'id':
    case 'timestamp': {
      const text = asText(value)
      return text === INVALID || text.trim() === '' ? INVALID : text
    }
    case 'text':
      return isBlank(value) ? '' : asText(value)
    case 'textOrNull':
      return isBlank(value) ? null : asText(value)
    case 'int':
      return isBlank(value) ? INVALID : parseInt32(value)
    case 'intOrNull':
      return isBlank(value) ? null : parseInt32(value)
    case 'nonNegInt': {
      const parsed = isBlank(value) ? INVALID : parseInt32(value)
      return parsed !== INVALID && parsed >= 0 ? parsed : INVALID
    }
    case 'bool':
      if (typeof value === 'boolean') return value
      if (typeof value === 'string') {
        const upper = value.trim().toUpperCase()
        if (upper === 'TRUE') return true
        if (upper === 'FALSE') return false
      }
      return INVALID
    case 'flag':
      // Older rows have no cell here, so anything but TRUE is false rather than invalid.
      return value === true || (typeof value === 'string' && value.trim().toUpperCase() === 'TRUE')
  }
}

/** Sheet cells → contract record, or null when any cell fails validation. */
export function fromCells<T extends SyncTable>(table: T, cells: readonly unknown[]): RemoteRecord<T> | null {
  const record: Record<string, unknown> = {}
  const columns = COLUMNS[table]
  for (let index = 0; index < columns.length; index += 1) {
    const { name, kind } = columns[index]
    const parsed = parseCell(kind, cells[index])
    if (parsed === INVALID) return null
    record[name] = parsed
  }
  return record as RemoteRecord<T>
}

/** True when both records would write the same cells, i.e. nothing changed since a push started. */
export function sameCells(table: SyncTable, a: object, b: object): boolean {
  return JSON.stringify(toCells(table, a)) === JSON.stringify(toCells(table, b))
}

/** Compare contract timestamps by instant (offsets can differ between devices). */
export function isNewer(candidate: string, current: string): boolean {
  const a = Date.parse(candidate)
  const b = Date.parse(current)
  if (Number.isFinite(a) && Number.isFinite(b)) return a > b
  return candidate > current
}
