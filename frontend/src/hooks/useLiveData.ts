import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db } from '../data/db'
import { SETTINGS_ID } from '../data/repo'
import type { Account, Category, Entry, Jar, Preset, Settings } from '../data/types'

interface LiveQueryState<T> {
  data: T
  loaded: boolean
}

function useLiveQueryState<T>(querier: () => Promise<T>, initialValue: T): LiveQueryState<T> {
  const [state, setState] = useState<LiveQueryState<T>>({
    data: initialValue,
    loaded: false,
  })

  useEffect(() => {
    let active = true
    const subscription = liveQuery(querier).subscribe({
      next: (data) => {
        if (active) {
          setState({ data, loaded: true })
        }
      },
      error: () => {
        if (active) {
          setState((prev) => ({ ...prev, loaded: true }))
        }
      },
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [querier])

  return state
}

const queryAccounts = () => db.accounts.toArray()
const queryCategories = () => db.categories.toArray()
const queryPresets = () => db.presets.toArray()
const queryJars = () => db.jars.toArray()
const queryEntries = () => db.entries.toArray()
const querySettings = () => db.settings.toArray()

const EMPTY_ACCOUNTS: Account[] = []
const EMPTY_CATEGORIES: Category[] = []
const EMPTY_PRESETS: Preset[] = []
const EMPTY_JARS: Jar[] = []
const EMPTY_ENTRIES: Entry[] = []
const EMPTY_SETTINGS: Settings[] = []

/** Live list of all accounts from Dexie. */
export function useAccounts(): Account[] {
  return useLiveQueryState(queryAccounts, EMPTY_ACCOUNTS).data
}

/** Live list of all categories from Dexie. */
export function useCategories(): Category[] {
  return useLiveQueryState(queryCategories, EMPTY_CATEGORIES).data
}

/** Live list of all presets from Dexie. */
export function usePresets(): Preset[] {
  return useLiveQueryState(queryPresets, EMPTY_PRESETS).data
}

/** Live list of all goal jars from Dexie. */
export function useJars(): Jar[] {
  return useLiveQueryState(queryJars, EMPTY_JARS).data
}

/** Live list of all ledger entries (including voided/superseded) from Dexie. */
export function useEntries(): Entry[] {
  return useLiveQueryState(queryEntries, EMPTY_ENTRIES).data
}

/** Live list of settings rows from Dexie. */
export function useSettings(): Settings[] {
  return useLiveQueryState(querySettings, EMPTY_SETTINGS).data
}

/** Live single settings record plus loaded status so callers avoid premature redirects. */
export function useSettingsStatus(): { settings: Settings | undefined; loaded: boolean } {
  const { data, loaded } = useLiveQueryState(querySettings, EMPTY_SETTINGS)
  const settings = data.find((row) => row.id === SETTINGS_ID) ?? data[0]
  return { settings, loaded }
}
