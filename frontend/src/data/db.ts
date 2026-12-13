import Dexie, { type EntityTable } from 'dexie'
import type { Account, Category, Entry, Jar, Preset, Settings } from './types'

export class BumsDB extends Dexie {
  declare accounts: EntityTable<Account, 'id'>
  declare categories: EntityTable<Category, 'id'>
  declare presets: EntityTable<Preset, 'id'>
  declare jars: EntityTable<Jar, 'id'>
  declare entries: EntityTable<Entry, 'id'>
  declare settings: EntityTable<Settings, 'id'>

  constructor(name = 'bums') {
    super(name)
    this.version(1).stores({
      accounts: 'id, synced',
      categories: 'id, synced, kind',
      presets: 'id, synced, categoryId, accountId',
      jars: 'id, synced, pinOrder',
      entries: 'id, synced, occurredAt, accountId, toAccountId, jarId, categoryId, type, supersedes',
      settings: 'id, synced',
    })
  }
}

export const db = new BumsDB()
