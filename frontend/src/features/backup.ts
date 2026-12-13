import { db } from '../data/db'
import type { Account, Category, Entry, Jar, Preset, Settings } from '../data/types'

export const BACKUP_VERSION = 1

export interface BackupTables {
  accounts: Account[]
  categories: Category[]
  presets: Preset[]
  jars: Jar[]
  entries: Entry[]
  settings: Settings[]
}

export interface BackupFile {
  app: 'bums'
  version: number
  exportedAt: string
  tables: BackupTables
}

export type ParseBackupResult = { ok: true; backup: BackupFile } | { ok: false; error: string }

// A field rule: a plain type, a money rule (integer centavos), or a fixed list of allowed values.
type FieldRule =
  | 'string'
  | 'number'
  | 'boolean'
  | 'string|null'
  | 'number|null'
  | 'money'
  | 'money>=0'
  | 'money|null'
  | { oneOf: readonly (string | null)[] }

const ACCOUNT_KINDS = ['cash', 'bank', 'ewallet'] as const
const CATEGORY_KINDS = ['need', 'want'] as const
const ENTRY_TYPES = ['expense', 'income', 'transfer', 'jar_add', 'jar_withdraw', 'adjustment'] as const
const VERDICTS = ['worth', 'regret', null] as const

// Per-table checks: enough to refuse a wrong, truncated or hand-edited file before wiping data.
const REQUIRED_FIELDS: Record<keyof BackupTables, Record<string, FieldRule>> = {
  accounts: {
    id: 'string',
    name: 'string',
    kind: { oneOf: ACCOUNT_KINDS },
    openingBalance: 'money',
    archived: 'boolean',
  },
  categories: { id: 'string', name: 'string', kind: { oneOf: CATEGORY_KINDS }, archived: 'boolean' },
  presets: {
    id: 'string',
    name: 'string',
    categoryId: 'string',
    amount: 'money>=0',
    accountId: 'string',
    archived: 'boolean',
  },
  jars: { id: 'string', name: 'string', target: 'money>=0', archived: 'boolean' },
  entries: {
    id: 'string',
    type: { oneOf: ENTRY_TYPES },
    amount: 'money>=0',
    delta: 'money|null',
    fee: 'money>=0',
    verdict: { oneOf: VERDICTS },
    occurredAt: 'string',
    voided: 'boolean',
    supersedes: 'string|null',
  },
  settings: {
    id: { oneOf: ['settings'] },
    checkinTime: 'string',
    alertThreshold: 'money>=0',
    alertsPerDay: 'number',
    setupDone: 'boolean',
  },
}

const TABLE_NAMES = Object.keys(REQUIRED_FIELDS) as (keyof BackupTables)[]

function matchesRule(value: unknown, rule: FieldRule): boolean {
  if (typeof rule === 'object') {
    return rule.oneOf.includes(value as string | null)
  }
  switch (rule) {
    case 'string|null':
      return value === null || typeof value === 'string'
    case 'number|null':
      return value === null || typeof value === 'number'
    case 'money':
      return Number.isInteger(value)
    case 'money>=0':
      return Number.isInteger(value) && (value as number) >= 0
    case 'money|null':
      return value === null || Number.isInteger(value)
    default:
      return typeof value === rule
  }
}

function describeRule(rule: FieldRule): string {
  if (typeof rule === 'object') {
    return `one of ${rule.oneOf.map((v) => (v === null ? 'null' : `"${v}"`)).join(', ')}`
  }
  switch (rule) {
    case 'money':
      return 'a whole number of centavos'
    case 'money>=0':
      return 'a whole number of centavos, 0 or more'
    case 'money|null':
      return 'a whole number of centavos or null'
    default:
      return rule.replace('|', ' or ')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Read every table into one backup object. */
export async function exportBackup(now: Date = new Date()): Promise<BackupFile> {
  const [accounts, categories, presets, jars, entries, settings] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.presets.toArray(),
    db.jars.toArray(),
    db.entries.toArray(),
    db.settings.toArray(),
  ])
  return {
    app: 'bums',
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    tables: { accounts, categories, presets, jars, entries, settings },
  }
}

/** File name like bums-backup-2026-12-13.json, using the local date. */
export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `bums-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

/** Parse and validate backup text; never touches the database. */
export function parseBackup(text: string): ParseBackupResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  if (!isRecord(parsed) || parsed.app !== 'bums' || !isRecord(parsed.tables)) {
    return { ok: false, error: 'This is not a BUMs backup file.' }
  }
  if (parsed.version !== BACKUP_VERSION) {
    return { ok: false, error: `Unsupported backup version: ${String(parsed.version)}.` }
  }

  const tables = parsed.tables
  for (const name of TABLE_NAMES) {
    const rows = tables[name]
    if (!Array.isArray(rows)) {
      return { ok: false, error: `Backup is missing the ${name} table.` }
    }
    for (const [index, row] of rows.entries()) {
      if (!isRecord(row)) {
        return { ok: false, error: `Row ${index + 1} in ${name} is not an object.` }
      }
      for (const [field, rule] of Object.entries(REQUIRED_FIELDS[name])) {
        if (!matchesRule(row[field], rule)) {
          return {
            ok: false,
            error: `Row ${index + 1} in ${name} has a bad "${field}": it must be ${describeRule(rule)}.`,
          }
        }
      }
    }
  }

  return { ok: true, backup: parsed as unknown as BackupFile }
}

/** Replace all local data with the backup in one transaction, so a failure changes nothing. */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  const { tables } = backup
  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.presets, db.jars, db.entries, db.settings],
    async () => {
      await Promise.all(db.tables.map((table) => table.clear()))
      await db.accounts.bulkPut(tables.accounts)
      await db.categories.bulkPut(tables.categories)
      await db.presets.bulkPut(tables.presets)
      await db.jars.bulkPut(tables.jars)
      await db.entries.bulkPut(tables.entries)
      await db.settings.bulkPut(tables.settings)
    },
  )
}

/** Start a browser download of text content. */
export function downloadText(fileName: string, text: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Revoke later; some browsers start the download asynchronously.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
