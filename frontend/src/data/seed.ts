import { SETTINGS_ID, toLocalIso } from './repo'
import type { Category, Preset, Settings } from './types'

const seedTimestamp = toLocalIso()

export const starterCategories: Category[] = [
  {
    id: crypto.randomUUID(),
    name: 'Lunch',
    emoji: 'lunch',
    kind: 'need',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Commute',
    emoji: 'bus',
    kind: 'need',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'School',
    emoji: 'book',
    kind: 'need',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Bills',
    emoji: 'receipt',
    kind: 'need',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Snacks',
    emoji: 'snack',
    kind: 'want',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Entertainment',
    emoji: 'game',
    kind: 'want',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Shopping',
    emoji: 'bag',
    kind: 'want',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
  {
    id: crypto.randomUUID(),
    name: 'Other',
    emoji: 'spark',
    kind: 'want',
    archived: false,
    updatedAt: seedTimestamp,
    synced: 0,
  },
]

function resolveCategoryId(categoryIds: Record<string, string>, name: string): string {
  return categoryIds[name] ?? categoryIds[name.toLowerCase()] ?? ''
}

/**
 * Build the 4 starter one-tap presets bound to the chosen account and category IDs.
 */
export function starterPresets(accountId: string, categoryIds: Record<string, string>): Preset[] {
  const now = toLocalIso()

  return [
    {
      id: crypto.randomUUID(),
      name: 'Lunch',
      emoji: 'lunch',
      categoryId: resolveCategoryId(categoryIds, 'Lunch'),
      amount: 7500,
      accountId,
      useCount: 0,
      recentEdits: 0,
      archived: false,
      updatedAt: now,
      synced: 0,
    },
    {
      id: crypto.randomUUID(),
      name: 'Jeep',
      emoji: 'bus',
      categoryId: resolveCategoryId(categoryIds, 'Commute'),
      amount: 1300,
      accountId,
      useCount: 0,
      recentEdits: 0,
      archived: false,
      updatedAt: now,
      synced: 0,
    },
    {
      id: crypto.randomUUID(),
      name: 'Coffee',
      emoji: 'coffee',
      categoryId: resolveCategoryId(categoryIds, 'Snacks'),
      amount: 12000,
      accountId,
      useCount: 0,
      recentEdits: 0,
      archived: false,
      updatedAt: now,
      synced: 0,
    },
    {
      id: crypto.randomUUID(),
      name: 'Milk tea',
      emoji: 'milktea',
      categoryId: resolveCategoryId(categoryIds, 'Snacks'),
      amount: 15000,
      accountId,
      useCount: 0,
      recentEdits: 0,
      archived: false,
      updatedAt: now,
      synced: 0,
    },
  ]
}

/**
 * Build the initial Settings row with contract defaults.
 */
export function createDefaultSettings(): Settings {
  return {
    id: SETTINGS_ID,
    checkinTime: '20:00',
    alertThreshold: 10000,
    alertsPerDay: 3,
    lastCheckinDate: null,
    streak: 0,
    setupDone: false,
    updatedAt: toLocalIso(),
    synced: 0,
  }
}
