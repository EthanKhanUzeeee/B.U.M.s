import { db } from './db'
import type { Account, Category, Entry, EntryType, Jar, Preset, Settings } from './types'

export const SETTINGS_ID = 'settings'

/**
 * Format a Date as an ISO 8601 string in local time with numeric offset, e.g. 2026-12-13T20:05:00+08:00.
 */
export function toLocalIso(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = date.getFullYear()
  const month = pad(date.getMonth() + 1)
  const day = pad(date.getDate())
  const hours = pad(date.getHours())
  const minutes = pad(date.getMinutes())
  const seconds = pad(date.getSeconds())

  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absOffset = Math.abs(offsetMinutes)
  const offsetHours = pad(Math.floor(absOffset / 60))
  const offsetMins = pad(absOffset % 60)

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offsetHours}:${offsetMins}`
}

export type NewEntryInput = Partial<Omit<Entry, 'type'>> & { type: EntryType }

export type EntryChanges = Partial<Omit<Entry, 'id' | 'supersedes' | 'updatedAt' | 'synced'>>

/**
 * Append a new ledger entry, filling id, updatedAt, synced = 0, and contract defaults.
 */
export async function addEntry(partial: NewEntryInput): Promise<Entry> {
  const now = toLocalIso()
  const entry: Entry = {
    id: partial.id ?? crypto.randomUUID(),
    type: partial.type,
    amount: partial.amount ?? 0,
    delta: partial.delta ?? null,
    accountId: partial.accountId ?? null,
    toAccountId: partial.toAccountId ?? null,
    fee: partial.fee ?? 0,
    categoryId: partial.categoryId ?? null,
    jarId: partial.jarId ?? null,
    presetId: partial.presetId ?? null,
    note: partial.note ?? '',
    verdict: partial.verdict ?? null,
    occurredAt: partial.occurredAt ?? now,
    supersedes: partial.supersedes ?? null,
    voided: partial.voided ?? false,
    updatedAt: now,
    synced: 0,
  }

  await db.entries.add(entry)
  return entry
}

/**
 * Append a voiding entry that supersedes an existing entry without mutating the old record.
 */
export async function voidEntry(id: string): Promise<Entry> {
  const existing = await db.entries.get(id)
  if (!existing) {
    throw new Error(`Entry not found: ${id}`)
  }

  const voidedEntry: Entry = {
    ...existing,
    id: crypto.randomUUID(),
    supersedes: existing.id,
    voided: true,
    updatedAt: toLocalIso(),
    synced: 0,
  }

  await db.entries.add(voidedEntry)
  return voidedEntry
}

/**
 * Append a replacement entry that supersedes an existing entry without mutating the old record.
 */
export async function editEntry(id: string, changes: EntryChanges): Promise<Entry> {
  const existing = await db.entries.get(id)
  if (!existing) {
    throw new Error(`Entry not found: ${id}`)
  }

  const replacement: Entry = {
    ...existing,
    ...changes,
    id: crypto.randomUUID(),
    supersedes: existing.id,
    voided: changes.voided ?? existing.voided,
    updatedAt: toLocalIso(),
    synced: 0,
  }

  await db.entries.add(replacement)
  return replacement
}

export interface UpsertTableMap {
  accounts: Account
  categories: Category
  presets: Preset
  jars: Jar
  settings: Settings
}

export type UpsertTableName = keyof UpsertTableMap

export type UpsertInput<T extends { id: string; updatedAt: string; synced: 0 | 1 }> = Omit<
  T,
  'id' | 'updatedAt' | 'synced'
> & {
  id?: string
  updatedAt?: string
  synced?: 0 | 1
}

export type AnyUpsertInput =
  | UpsertInput<Account>
  | UpsertInput<Category>
  | UpsertInput<Preset>
  | UpsertInput<Jar>
  | UpsertInput<Settings>

/**
 * Insert or update a row in a non-ledger table, setting updatedAt and synced = 0.
 */
export async function upsert(table: 'accounts', row: UpsertInput<Account>): Promise<Account>
export async function upsert(table: 'categories', row: UpsertInput<Category>): Promise<Category>
export async function upsert(table: 'presets', row: UpsertInput<Preset>): Promise<Preset>
export async function upsert(table: 'jars', row: UpsertInput<Jar>): Promise<Jar>
export async function upsert(table: 'settings', row: UpsertInput<Settings>): Promise<Settings>
export async function upsert(
  table: UpsertTableName,
  row: AnyUpsertInput,
): Promise<UpsertTableMap[UpsertTableName]> {
  const defaultId = table === 'settings' ? SETTINGS_ID : crypto.randomUUID()
  const updatedAt = toLocalIso()
  const id = row.id ?? defaultId

  switch (table) {
    case 'accounts': {
      const record: Account = {
        ...(row as UpsertInput<Account>),
        id,
        updatedAt,
        synced: 0,
      }
      await db.accounts.put(record)
      return record
    }
    case 'categories': {
      const record: Category = {
        ...(row as UpsertInput<Category>),
        id,
        updatedAt,
        synced: 0,
      }
      await db.categories.put(record)
      return record
    }
    case 'presets': {
      const record: Preset = {
        ...(row as UpsertInput<Preset>),
        id,
        updatedAt,
        synced: 0,
      }
      await db.presets.put(record)
      return record
    }
    case 'jars': {
      const record: Jar = {
        ...(row as UpsertInput<Jar>),
        id,
        updatedAt,
        synced: 0,
      }
      await db.jars.put(record)
      return record
    }
    case 'settings': {
      const record: Settings = {
        ...(row as UpsertInput<Settings>),
        id,
        updatedAt,
        synced: 0,
      }
      await db.settings.put(record)
      return record
    }
  }
}
