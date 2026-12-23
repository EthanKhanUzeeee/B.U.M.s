export type SyncFlag = 0 | 1

export type AccountKind = 'cash' | 'bank' | 'ewallet'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  emoji: string
  openingBalance: number
  lastCheckedAt: string | null
  archived: boolean
  /** Marker instead of row removal: sync would bring a removed row back. Missing means false. */
  deleted?: boolean
  updatedAt: string
  synced: SyncFlag
}

export type CategoryKind = 'need' | 'want'

export interface Category {
  id: string
  name: string
  emoji: string
  kind: CategoryKind
  archived: boolean
  updatedAt: string
  synced: SyncFlag
}

export interface Preset {
  id: string
  name: string
  emoji: string
  categoryId: string
  amount: number
  accountId: string
  useCount: number
  recentEdits: number
  archived: boolean
  updatedAt: string
  synced: SyncFlag
}

export interface Jar {
  id: string
  name: string
  emoji: string
  target: number
  deadline: string | null
  pinOrder: 1 | 2 | 3 | null
  archived: boolean
  /** Marker instead of row removal: sync would bring a removed row back. Missing means false. */
  deleted?: boolean
  updatedAt: string
  synced: SyncFlag
}

export type EntryType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'jar_add'
  | 'jar_withdraw'
  | 'adjustment'

export type EntryVerdict = 'worth' | 'regret'

export interface Entry {
  id: string
  type: EntryType
  amount: number
  delta: number | null
  accountId: string | null
  toAccountId: string | null
  fee: number
  categoryId: string | null
  jarId: string | null
  presetId: string | null
  note: string
  verdict: EntryVerdict | null
  occurredAt: string
  supersedes: string | null
  voided: boolean
  updatedAt: string
  synced: SyncFlag
}

export interface Settings {
  id: string
  checkinTime: string
  alertThreshold: number
  alertsPerDay: number
  lastCheckinDate: string | null
  streak: number
  setupDone: boolean
  updatedAt: string
  synced: SyncFlag
}
