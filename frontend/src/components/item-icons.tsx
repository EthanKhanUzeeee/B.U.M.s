import type { ReactNode } from 'react'

// Order here is the order IconPicker shows.
export const ICON_KEYS = [
  'lunch',
  'bus',
  'coffee',
  'milktea',
  'book',
  'receipt',
  'snack',
  'game',
  'bag',
  'spark',
  'cash',
  'bank',
  'phone',
  'card',
  'coin',
  'wallet',
  'jar',
  'plane',
  'home',
  'graduation',
  'gift',
  'alert',
  'beach',
  'laptop',
  'target',
  'shield',
  'flame',
  'tag',
] as const

export type IconKey = (typeof ICON_KEYS)[number]

export const ICON_NAMES: Record<IconKey, string> = {
  lunch: 'Lunch',
  bus: 'Bus',
  coffee: 'Coffee',
  milktea: 'Milk tea',
  book: 'Book',
  receipt: 'Receipt',
  snack: 'Snack',
  game: 'Game',
  bag: 'Shopping bag',
  spark: 'Other',
  cash: 'Cash',
  bank: 'Bank',
  phone: 'Phone',
  card: 'Card',
  coin: 'Coin',
  wallet: 'Wallet',
  jar: 'Jar',
  plane: 'Plane',
  home: 'Home',
  graduation: 'Graduation',
  gift: 'Gift',
  alert: 'Alert',
  beach: 'Beach',
  laptop: 'Laptop',
  target: 'Target',
  shield: 'Shield',
  flame: 'Flame',
  tag: 'Tag',
}

// All drawings sit on the 24x24 BaseIcon grid inside a 2-3px margin.
export const ICON_DRAWINGS: Record<IconKey, ReactNode> = {
  lunch: (
    <>
      <path d="M3 12h18a9 9 0 0 1-6 8.5H9A9 9 0 0 1 3 12Z" />
      <path d="M7 12a5 5 0 0 1 10 0" />
      <path d="m14 8.5 5-5.5" />
    </>
  ),
  bus: (
    <>
      <rect x="4" y="3" width="16" height="15" rx="3" />
      <path d="M4 11h16" />
      <path d="M8 14.5h.01M16 14.5h.01" />
      <path d="M7 18v3M17 18v3" />
    </>
  ),
  coffee: (
    <>
      <path d="M4 9h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" />
      <path d="M16 11h1.5a3 3 0 0 1 0 6H16" />
      <path d="M8 3v3M12 3v3" />
    </>
  ),
  milktea: (
    <>
      <path d="M5 8h14" />
      <path d="M6.5 8 8 20a1.5 1.5 0 0 0 1.5 1h5A1.5 1.5 0 0 0 16 20l1.5-12" />
      <path d="m12 8 2-5h3" />
      <path d="M10 17.5h.01M14 17.5h.01M12 15h.01" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C10 5 7 4.5 3 5v14c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Z" />
      <path d="M12 6.5v14" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21V3Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  snack: (
    <>
      <path d="M5.5 10h13L17 21H7L5.5 10Z" />
      <path d="M10 10l.5 11M14 10l-.5 11" />
      <path d="M6 10a2.8 2.8 0 0 1 2.5-4 3.5 3.5 0 0 1 7 0 2.8 2.8 0 0 1 2.5 4" />
    </>
  ),
  game: (
    <>
      <path d="M8 7h8a5 5 0 0 1 5 5l.5 4a2.5 2.5 0 0 1-4.5 1.8L15.5 16h-7L7 17.8A2.5 2.5 0 0 1 2.5 16L3 12a5 5 0 0 1 5-5Z" />
      <path d="M8 10v3M6.5 11.5h3" />
      <path d="M15 12.5h.01M17.5 10.5h.01" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l-1 13H6L5 8Z" />
      <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
    </>
  ),
  // Not a sparkle: the owner reads sparkles as generic AI styling.
  spark: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h.01M12 12h.01M16 12h.01" />
    </>
  ),
  cash: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 12h.01M17.5 12h.01" />
    </>
  ),
  bank: (
    <>
      <path d="M3 9 12 3l9 6H3Z" />
      <path d="M6 12v5M10 12v5M14 12v5M18 12v5" />
      <path d="M3 21h18" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 10h18" />
      <path d="M7 15h4" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 10v4" />
    </>
  ),
  wallet: (
    <>
      <path d="M17 7V4.5L5 6.5" />
      <rect x="3" y="7" width="18" height="13" rx="2.5" />
      <path d="M21 11h-4.5a2.5 2.5 0 0 0 0 5H21" />
    </>
  ),
  jar: (
    <>
      <rect x="7" y="3" width="10" height="3" rx="1" />
      <path d="M8 6v1.5A3 3 0 0 0 5 10.5V18a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7.5a3 3 0 0 0-3-3V6" />
      <path d="M9 14h6" />
    </>
  ),
  plane: (
    <path d="M10.5 9V4.5a1.5 1.5 0 0 1 3 0V9l7.5 5v2l-7.5-2.5V18l2.5 1.8V21l-4-1-4 1v-1.2L10.5 18v-4.5L3 16v-2l7.5-5Z" />
  ),
  home: (
    <>
      <path d="m3 11 9-8 9 8" />
      <path d="M5.5 9.5V21h13V9.5" />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  graduation: (
    <>
      <path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Z" />
      <path d="M6.5 11.5V17c3 2.5 8 2.5 11 0v-5.5" />
      <path d="M21.5 9v6" />
    </>
  ),
  gift: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M5 12v9h14v-9M12 8v13" />
      <path d="M12 8C10 8 7.5 7 7.5 5s3.5-2.5 4.5 3c1-5.5 4.5-5 4.5-3S14 8 12 8Z" />
    </>
  ),
  alert: (
    <>
      <path d="M7 18v-6a5 5 0 0 1 10 0v6" />
      <rect x="4" y="18" width="16" height="3" rx="1" />
      <path d="M12 2.5V4M4 5.5 5.5 7M20 5.5 18.5 7" />
    </>
  ),
  beach: (
    <>
      <path d="M3 11a9 8 0 0 1 18 0H3Z" />
      <path d="M12 11v10" />
      <path d="M7 21h10" />
    </>
  ),
  laptop: (
    <>
      <rect x="5" y="5" width="14" height="11" rx="2" />
      <path d="M2.5 19h19" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5c0 5 3 8.5 7.5 10 4.5-1.5 7.5-5 7.5-10V6L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  flame: (
    <>
      <path d="M12 3c1 4 7 6 7 11.5a7 6.5 0 0 1-14 0C5 11 7 9 8 8c0 2 1 3 2 3.5C10 8 10.5 5 12 3Z" />
      <path d="M12 21c-4 0-3-4 0-6.5 3 2.5 4 6.5 0 6.5Z" />
    </>
  ),
  tag: (
    <>
      <path d="M3 4a1 1 0 0 1 1-1h8l9 9-9 9-9-9V4Z" />
      <path d="M8 8h.01" />
    </>
  ),
}

// Keys are stored without U+FE0F (emoji variation selector); lookups strip it too.
export const LEGACY_EMOJI: Record<string, IconKey> = {
  '🍱': 'lunch',
  '🚌': 'bus',
  '☕': 'coffee',
  '🧋': 'milktea',
  '📚': 'book',
  '🧾': 'receipt',
  '🍿': 'snack',
  '🎮': 'game',
  '🛍': 'bag',
  '✨': 'spark',
  '💵': 'cash',
  '💸': 'cash',
  '💰': 'cash',
  '🏦': 'bank',
  '📱': 'phone',
  '💳': 'card',
  '🪙': 'coin',
  '👛': 'wallet',
  '🫙': 'jar',
  '✈': 'plane',
  '🏠': 'home',
  '🎓': 'graduation',
  '🎁': 'gift',
  '🚨': 'alert',
  '🏖': 'beach',
  '💻': 'laptop',
  '🎯': 'target',
  '🛡': 'shield',
  '🔥': 'flame',
}

export function resolveIconKey(value: string | undefined): IconKey {
  if (!value) return 'tag'
  if ((ICON_KEYS as readonly string[]).includes(value)) return value as IconKey
  const emoji = value.replaceAll('\uFE0F', '')
  // hasOwn guard: "toString" and friends must not resolve to prototype members.
  return Object.prototype.hasOwnProperty.call(LEGACY_EMOJI, emoji) ? LEGACY_EMOJI[emoji] : 'tag'
}
