/** Only files this app creates or opens are visible with this scope, never the rest of the Drive. */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

export const SHEET_TITLE = 'BUMs Data'

export const STORAGE_KEYS = {
  sheetId: 'bums.sheetId',
  email: 'bums.syncEmail',
  lastSyncedAt: 'bums.lastSyncedAt',
} as const

export const LOCAL_WRITE_DEBOUNCE_MS = 2000

/** Read lazily so tests can stub the env after import. */
export function getClientId(): string {
  const value: unknown = import.meta.env.VITE_GOOGLE_CLIENT_ID
  return typeof value === 'string' ? value.trim() : ''
}

export function isSyncConfigured(): boolean {
  return getClientId() !== ''
}

// localStorage can throw in private modes; sync must never crash the app because of it.
export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Ignore: the value is only a convenience cache.
  }
}
