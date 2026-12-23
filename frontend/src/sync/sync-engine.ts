import { liveQuery } from 'dexie'
import { db } from '../data/db'
import { toLocalIso } from '../data/repo'
import {
  LOCAL_WRITE_DEBOUNCE_MS,
  STORAGE_KEYS,
  isSyncConfigured,
  readStored,
  writeStored,
} from './config'
import { AuthRequiredError, GoogleApiError, NetworkError } from './errors'
import {
  clearAccessToken,
  hasAccessToken,
  loadGis,
  requestSignInToken,
  revokeAccessToken,
} from './google'
import {
  SYNC_TABLES,
  fromCells,
  headerRow,
  isNewer,
  sameCells,
  toCells,
  type AnySyncRecord,
  type Cell,
  type RemoteRecord,
  type SyncTable,
} from './rows'
import {
  appendRows,
  batchUpdateValues,
  createSpreadsheet,
  ensureTabs,
  fetchAccountEmail,
  findSpreadsheet,
  readAllTabs,
} from './sheets'

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'needs-auth' | 'error'

export interface SyncStatus {
  email: string | null
  phase: SyncPhase
  lastSyncedAt: string | null
  message: string | null
  /** Remote rows that failed validation in the last pull. */
  skipped: number
  online: boolean
  /** This page load passed the login screen (signed in, or chose to continue offline). */
  unlocked: boolean
}

export interface SyncResult {
  pulled: number
  pushed: number
  skipped: number
}

const listeners = new Set<() => void>()
let status: SyncStatus = initialStatus()

function initialStatus(): SyncStatus {
  return {
    email: readStored(STORAGE_KEYS.email),
    phase: 'idle',
    lastSyncedAt: readStored(STORAGE_KEYS.lastSyncedAt),
    message: null,
    skipped: 0,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    unlocked: false,
  }
}

function setStatus(change: Partial<SyncStatus>) {
  status = { ...status, ...change }
  for (const listener of listeners) listener()
}

export function getSyncStatus(): SyncStatus {
  return status
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function syncTable(table: SyncTable) {
  return db.table<AnySyncRecord, string>(table)
}

/** Count of local rows not yet written to the sheet, across every table. */
export async function countPending(): Promise<number> {
  const counts = await Promise.all(
    SYNC_TABLES.map((table) => syncTable(table).where('synced').equals(0).count()),
  )
  return counts.reduce((sum, count) => sum + count, 0)
}

async function markAllUnsynced(): Promise<void> {
  await db.transaction('rw', SYNC_TABLES.map(syncTable), async () => {
    for (const table of SYNC_TABLES) await syncTable(table).toCollection().modify({ synced: 0 })
  })
}

/**
 * Use the saved sheet id; otherwise find or create "BUMs Data". A newly linked sheet may lack
 * rows this device already marked synced elsewhere, so everything is queued for push (updates
 * by id, never duplicates).
 */
async function linkSpreadsheet(): Promise<string> {
  const saved = readStored(STORAGE_KEYS.sheetId)
  if (saved) return saved
  let sheetId = await findSpreadsheet()
  if (sheetId) await ensureTabs(sheetId)
  else sheetId = await createSpreadsheet()
  await markAllUnsynced()
  writeStored(STORAGE_KEYS.sheetId, sheetId)
  return sheetId
}

interface ParsedTab {
  /** id → 1-based sheet row of its first occurrence. */
  rowById: Map<string, number>
  /** id → newest remote version. */
  records: Map<string, RemoteRecord>
  skipped: number
}

/** Parse one tab's cells; blank rows are ignored, malformed rows are counted and skipped. */
export function parseTab(table: SyncTable, values: readonly unknown[][]): ParsedTab {
  const rowById = new Map<string, number>()
  const records = new Map<string, RemoteRecord>()
  let skipped = 0
  values.forEach((cells, index) => {
    if (index === 0) return // header row
    if (!cells || cells.every((cell) => cell === '' || cell === null || cell === undefined)) return
    const record = fromCells(table, cells)
    if (!record) {
      skipped += 1
      return
    }
    if (!rowById.has(record.id)) rowById.set(record.id, index + 1)
    const existing = records.get(record.id)
    if (!existing || isNewer(record.updatedAt, existing.updatedAt)) records.set(record.id, record)
  })
  return { rowById, records, skipped }
}

/** Upsert remote rows that are newer than (or missing from) the local copy. Never deletes. */
async function applyRemote(table: SyncTable, records: Map<string, RemoteRecord>): Promise<number> {
  if (records.size === 0) return 0
  const store = syncTable(table)
  return db.transaction('rw', store, async () => {
    const ids = [...records.keys()]
    const locals = await store.bulkGet(ids)
    const toPut: AnySyncRecord[] = []
    ids.forEach((id, index) => {
      const remote = records.get(id)
      const local = locals[index]
      if (!remote) return
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        toPut.push({ ...remote, synced: 1 } as AnySyncRecord)
      }
    })
    if (toPut.length > 0) await store.bulkPut(toPut)
    return toPut.length
  })
}

/** Write unsynced rows: update the row whose column A id matches, else append. One batch each. */
async function pushTable(sheetId: string, table: SyncTable, rowById: Map<string, number>): Promise<number> {
  const store = syncTable(table)
  const pending = await store.where('synced').equals(0).toArray()
  if (pending.length === 0) return 0

  const updates: { range: string; values: Cell[][] }[] = []
  const appends: Cell[][] = []
  for (const record of pending) {
    const cells = toCells(table, record)
    const row = rowById.get(record.id)
    if (row) updates.push({ range: `${table}!A${row}`, values: [cells] })
    else appends.push(cells)
  }
  await batchUpdateValues(sheetId, updates)
  await appendRows(sheetId, table, appends)

  // Only mark rows that did not change while the request was in flight.
  return db.transaction('rw', store, async () => {
    const current = await store.bulkGet(pending.map((record) => record.id))
    let marked = 0
    for (let index = 0; index < pending.length; index += 1) {
      const now = current[index]
      if (now && sameCells(table, now, pending[index])) {
        await store.update(now.id, { synced: 1 })
        marked += 1
      }
    }
    return marked
  })
}

/**
 * Sheets made before a column was added have a short header row. Only a blank row or a real header
 * (first cell "id") is rewritten, so a data row is never overwritten.
 */
async function extendHeaders(sheetId: string, tabs: Record<SyncTable, unknown[][]>): Promise<void> {
  const outdated = SYNC_TABLES.filter((table) => {
    const header = tabs[table][0] ?? []
    return header.length < headerRow(table).length && (header.length === 0 || header[0] === 'id')
  })
  await batchUpdateValues(
    sheetId,
    outdated.map((table) => ({ range: `${table}!A1`, values: [headerRow(table)] })),
  )
}

async function syncOnce(): Promise<SyncResult> {
  let sheetId = await linkSpreadsheet()
  let tabs: Record<SyncTable, unknown[][]>
  try {
    tabs = await readAllTabs(sheetId)
  } catch (error) {
    // The saved sheet was deleted or belongs to another account: link again once.
    if (!(error instanceof GoogleApiError) || (error.status !== 404 && error.status !== 403)) throw error
    writeStored(STORAGE_KEYS.sheetId, null)
    sheetId = await linkSpreadsheet()
    tabs = await readAllTabs(sheetId)
  }

  await extendHeaders(sheetId, tabs)

  const result: SyncResult = { pulled: 0, pushed: 0, skipped: 0 }
  for (const table of SYNC_TABLES) {
    const parsed = parseTab(table, tabs[table])
    result.skipped += parsed.skipped
    result.pulled += await applyRemote(table, parsed.records)
    result.pushed += await pushTable(sheetId, table, parsed.rowById)
  }
  return result
}

function describeError(error: unknown): Partial<SyncStatus> {
  if (error instanceof NetworkError) return { phase: 'offline', message: error.message }
  if (error instanceof AuthRequiredError) return { phase: 'needs-auth', message: error.message }
  if (error instanceof GoogleApiError) {
    return { phase: 'error', message: `Google said: ${error.message}` }
  }
  return { phase: 'error', message: 'Sync failed. Your data is safe on this device.' }
}

async function runSync(): Promise<SyncResult | null> {
  // While a sign-in is being checked, its token may belong to the wrong account: do not use it.
  if (!isSyncConfigured() || !status.email || pendingLink) return null
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setStatus({ phase: 'offline', online: false, message: null })
    return null
  }
  if (!hasAccessToken()) {
    // Keep a failed sign-in's explanation on screen instead of replacing it with the generic one.
    const message = status.phase === 'needs-auth' ? status.message : new AuthRequiredError().message
    setStatus({ phase: 'needs-auth', message })
    return null
  }
  setStatus({ phase: 'syncing', message: null })
  try {
    const result = await syncOnce()
    const lastSyncedAt = toLocalIso()
    writeStored(STORAGE_KEYS.lastSyncedAt, lastSyncedAt)
    setStatus({ phase: 'idle', lastSyncedAt, skipped: result.skipped, message: null })
    return result
  } catch (error) {
    // Rows stay synced = 0, so the next trigger retries them; nothing is lost.
    setStatus(describeError(error))
    return null
  }
}

let inflight: Promise<SyncResult | null> | null = null
let rerun = false

/** Run a sync now; calls made while one is running are coalesced into one follow-up run. */
export function syncNow(): Promise<SyncResult | null> {
  if (inflight) {
    rerun = true
    return inflight
  }
  inflight = (async () => {
    let last: SyncResult | null = null
    try {
      do {
        rerun = false
        last = await runSync()
      } while (rerun)
    } finally {
      inflight = null
    }
    return last
  })()
  return inflight
}

let pendingLink: Promise<string | null> | null = null

/** Ask Google for a token and accept it only for this device's account. Returns why it failed. */
async function linkAccount(): Promise<string | null> {
  try {
    await requestSignInToken()
    let email: string | null = null
    try {
      email = await fetchAccountEmail()
    } catch {
      email = null
    }
    // A label without "@" means Google never told us the address, so any account may replace it.
    const linked = status.email?.includes('@') ? status.email : null
    if (linked && !email) {
      clearAccessToken()
      throw new AuthRequiredError('Could not check which Google account this is. Try again.')
    }
    if (linked && email && email.toLowerCase() !== linked.toLowerCase()) {
      await revokeAccessToken()
      throw new AuthRequiredError(`This device uses ${linked}. Sign in with that account.`)
    }
    // Previous account's sheet must not receive this account's data.
    if (!linked) writeStored(STORAGE_KEYS.sheetId, null)
    const label = email ?? 'your Google account'
    writeStored(STORAGE_KEYS.email, label)
    setStatus({ email: label, phase: 'idle', message: null })
    return null
  } catch (error) {
    const change = describeError(error)
    setStatus(change)
    return change.message ?? 'Google sign-in failed. Try again.'
  }
}

/**
 * Interactive sign-in from a button tap, then a sync. A device with finished setup opens right away;
 * a new one waits for the first sync so existing data shows instead of Setup.
 * Returns null on success, otherwise the message to show.
 */
export async function signIn(): Promise<string | null> {
  if (!isSyncConfigured()) return null
  pendingLink ??= linkAccount().finally(() => {
    pendingLink = null
  })
  const failure = await pendingLink
  if (failure) return failure
  const settings = await db.settings.get('settings')
  if (settings?.setupDone === true) {
    // Unlock once only: a late second unlock would reopen the app after a quick Sign out.
    setStatus({ unlocked: true })
    void syncNow()
  } else {
    await syncNow()
    setStatus({ unlocked: true })
  }
  return null
}

/** Open the app without Google for this page load; the login screen offers this only offline. */
export function continueOffline(): void {
  setStatus({ unlocked: true })
}

/** Revoke the token and forget the link; local data and pending rows stay on the device. */
export async function signOut(): Promise<void> {
  await revokeAccessToken()
  writeStored(STORAGE_KEYS.email, null)
  writeStored(STORAGE_KEYS.sheetId, null)
  writeStored(STORAGE_KEYS.lastSyncedAt, null)
  setStatus({
    email: null,
    phase: 'idle',
    lastSyncedAt: null,
    message: null,
    skipped: 0,
    unlocked: false,
  })
}

/**
 * Install the automatic triggers: app start, focus / visible again, back online, and 2 s after
 * any local write. Returns a cleanup function.
 */
export function startSync(): () => void {
  if (!isSyncConfigured()) return () => {}

  // Preload GIS so a later Sign in tap can open its popup within the user gesture.
  loadGis().catch(() => {})

  let debounce: number | undefined
  const trigger = () => {
    if (status.email) void syncNow()
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') trigger()
  }
  const onOnline = () => {
    setStatus({ online: true })
    trigger()
  }
  const onOffline = () => setStatus({ online: false, phase: 'offline', message: null })

  window.addEventListener('focus', trigger)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)

  // Every local write sets synced = 0, so watching the pending count catches all of them.
  const subscription = liveQuery(countPending).subscribe({
    next: (count) => {
      if (count === 0 || !status.email) return
      window.clearTimeout(debounce)
      debounce = window.setTimeout(trigger, LOCAL_WRITE_DEBOUNCE_MS)
    },
    error: () => {},
  })

  trigger()

  return () => {
    window.clearTimeout(debounce)
    subscription.unsubscribe()
    window.removeEventListener('focus', trigger)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

/** Test-only: reload status from storage and drop any in-flight run. */
export function resetSyncForTests(): void {
  inflight = null
  rerun = false
  pendingLink = null
  status = initialStatus()
  for (const listener of listeners) listener()
}
