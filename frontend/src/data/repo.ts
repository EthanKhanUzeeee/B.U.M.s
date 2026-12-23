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
 * Follow the supersede chain from an id to its latest entry, so callers holding an old id
 * (e.g. an Undo bar captured before a verdict edit) still act on the live version.
 */
async function resolveHead(id: string): Promise<Entry> {
  const start = await db.entries.get(id)
  if (!start) {
    throw new Error(`Entry not found: ${id}`)
  }
  let current: Entry = start
  const seen = new Set<string>([current.id])
  for (;;) {
    const successors: Entry[] = await db.entries.where('supersedes').equals(current.id).toArray()
    // A fork should not happen locally; if sync ever creates one, the newest write wins.
    const next: Entry | undefined = successors.reduce<Entry | undefined>(
      (best, e) =>
        !best || e.updatedAt > best.updatedAt || (e.updatedAt === best.updatedAt && e.id > best.id)
          ? e
          : best,
      undefined,
    )
    if (!next || seen.has(next.id)) {
      return current
    }
    seen.add(next.id)
    current = next
  }
}

/**
 * Append a voiding entry that supersedes the latest version of an entry without mutating old records.
 */
export async function voidEntry(id: string): Promise<Entry> {
  return db.transaction('rw', db.entries, async () => {
    const existing = await resolveHead(id)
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
  })
}

/**
 * Append a replacement entry that supersedes the latest version of an entry without mutating old records.
 */
export async function editEntry(id: string, changes: EntryChanges): Promise<Entry> {
  return db.transaction('rw', db.entries, async () => {
    const existing = await resolveHead(id)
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
  })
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

export interface DeletedAccountSnapshot {
  /** The account as it was before the delete. */
  account: Account
  /** One-tap buttons the delete moved off the account. */
  presetIds: string[]
  movedTo: string | null
}

/**
 * Mark an account deleted and move its active one-tap buttons to another account. No row is removed
 * and no entry is touched.
 */
export async function deleteAccount(
  id: string,
  movePresetsTo: string | null = null,
): Promise<DeletedAccountSnapshot> {
  return db.transaction('rw', db.accounts, db.presets, async () => {
    const account = await db.accounts.get(id)
    if (!account || account.deleted) {
      throw new Error(`Account not found: ${id}`)
    }
    const others = (await db.accounts.toArray()).filter((a) => a.id !== id && !a.archived)
    if (!account.archived && others.length === 0) {
      throw new Error('Cannot delete the only account')
    }
    const presets = (await db.presets.toArray()).filter((p) => !p.archived && p.accountId === id)
    const movedTo = presets.length > 0 ? movePresetsTo : null
    if (presets.length > 0 && !others.some((a) => a.id === movedTo)) {
      throw new Error('Choose another account for the one-tap buttons')
    }

    await upsert('accounts', { ...account, archived: true, deleted: true })
    for (const preset of presets) {
      await upsert('presets', { ...preset, accountId: movedTo as string })
    }
    return { account: { ...account }, presetIds: presets.map((p) => p.id), movedTo }
  })
}

/**
 * Undo deleteAccount. A one-tap button moved elsewhere since the delete stays where it was put.
 */
export async function restoreAccount(snapshot: DeletedAccountSnapshot): Promise<void> {
  await db.transaction('rw', db.accounts, db.presets, async () => {
    await upsert('accounts', { ...snapshot.account, deleted: false })
    for (const presetId of snapshot.presetIds) {
      const preset = await db.presets.get(presetId)
      if (preset && preset.accountId === snapshot.movedTo) {
        await upsert('presets', { ...preset, accountId: snapshot.account.id })
      }
    }
  })
}
