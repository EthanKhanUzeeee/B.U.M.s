import { DRIVE_FILE_SCOPE, GIS_SCRIPT_SRC, getClientId } from './config'
import { AuthRequiredError, NetworkError } from './errors'

// Minimal shapes of the Google Identity Services token API we use (loaded at runtime, no npm types).
export interface GisTokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}

export interface GisTokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void
}

export interface GisOauth2 {
  initTokenClient(config: {
    client_id: string
    scope: string
    callback: (response: GisTokenResponse) => void
    error_callback?: (error: { type?: string; message?: string }) => void
  }): GisTokenClient
  revoke(accessToken: string, done?: () => void): void
  hasGrantedAllScopes(response: GisTokenResponse, ...scopes: string[]): boolean
}

interface GisWindow {
  google?: { accounts?: { oauth2?: GisOauth2 } }
}

// A request that never calls back (closed popup on some browsers) must not block sync forever.
const TOKEN_TIMEOUT_MS = 120_000
// Refresh a little early so a request never starts with a token about to expire.
const EXPIRY_MARGIN_MS = 60_000

let gisPromise: Promise<GisOauth2> | null = null
let tokenClient: GisTokenClient | null = null
let tokenClientId = ''
let accessToken: { value: string; expiresAt: number } | null = null
let inflight: Promise<string> | null = null
let waiter: { resolve: (token: string) => void; reject: (error: Error) => void } | null = null

function currentOauth2(): GisOauth2 | undefined {
  return (window as GisWindow).google?.accounts?.oauth2
}

/** Inject the GIS script once; resolves when `google.accounts.oauth2` is ready. */
export function loadGis(): Promise<GisOauth2> {
  const ready = currentOauth2()
  if (ready) return Promise.resolve(ready)
  if (gisPromise) return gisPromise

  gisPromise = new Promise<GisOauth2>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => {
      const oauth2 = currentOauth2()
      if (oauth2) {
        resolve(oauth2)
      } else {
        gisPromise = null
        reject(new AuthRequiredError('Google sign-in did not load.'))
      }
    }
    script.onerror = () => {
      // Allow a retry on the next trigger (usually we were offline).
      gisPromise = null
      script.remove()
      reject(new NetworkError('Could not load Google sign-in. Check your connection.'))
    }
    document.head.appendChild(script)
  })
  return gisPromise
}

function handleTokenResponse(oauth2: GisOauth2, response: GisTokenResponse) {
  const current = waiter
  waiter = null
  if (!current) return
  if (response.error || !response.access_token) {
    current.reject(new AuthRequiredError(response.error_description || 'Google sign-in was cancelled.'))
    return
  }
  if (!oauth2.hasGrantedAllScopes(response, DRIVE_FILE_SCOPE)) {
    current.reject(new AuthRequiredError('Allow BUMs to use its own files in your Drive to sync.'))
    return
  }
  const seconds = Number(response.expires_in) || 3600
  accessToken = {
    value: response.access_token,
    expiresAt: Date.now() + seconds * 1000 - EXPIRY_MARGIN_MS,
  }
  current.resolve(response.access_token)
}

function getTokenClient(oauth2: GisOauth2): GisTokenClient {
  const clientId = getClientId()
  if (!clientId) throw new AuthRequiredError('Add VITE_GOOGLE_CLIENT_ID to .env')
  if (tokenClient && tokenClientId === clientId) return tokenClient
  tokenClientId = clientId
  tokenClient = oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_FILE_SCOPE,
    callback: (response) => handleTokenResponse(oauth2, response),
    error_callback: (error) => {
      const current = waiter
      waiter = null
      current?.reject(
        new AuthRequiredError(
          error.type === 'popup_failed_to_open'
            ? 'The Google popup was blocked. Allow popups, then try again.'
            : 'Google sign-in was cancelled.',
        ),
      )
    },
  })
  return tokenClient
}

function openPopup(oauth2: GisOauth2): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const client = getTokenClient(oauth2)
    const timer = window.setTimeout(() => {
      waiter = null
      reject(new AuthRequiredError('Google sign-in timed out.'))
    }, TOKEN_TIMEOUT_MS)
    waiter = {
      resolve: (token) => {
        window.clearTimeout(timer)
        resolve(token)
      },
      reject: (error) => {
        window.clearTimeout(timer)
        reject(error)
      },
    }
    client.requestAccessToken({ prompt: 'select_account' })
  })
}

/**
 * Return the in-memory access token, never opening a Google window: background sync uses this, and
 * only a tap on a sign-in button may ask Google for a new token.
 */
export function getAccessToken(): Promise<string> {
  if (accessToken && Date.now() < accessToken.expiresAt) return Promise.resolve(accessToken.value)
  return Promise.reject(new AuthRequiredError())
}

/** Interactive sign-in from a button tap: lets the user pick the account and consent. */
export function requestSignInToken(): Promise<string> {
  if (inflight) return inflight
  const ready = currentOauth2()
  // With GIS already loaded the popup opens inside the tap; browsers block popups opened later.
  inflight = (ready ? openPopup(ready) : loadGis().then(openPopup)).finally(() => {
    inflight = null
  })
  return inflight
}

/** Forget the token so the next call re-requests it (after a 401). */
export function clearAccessToken(): void {
  accessToken = null
}

/** Revoke the current token at Google and forget it. Local data is untouched. */
export async function revokeAccessToken(): Promise<void> {
  const token = accessToken?.value
  accessToken = null
  const oauth2 = currentOauth2()
  if (!token || !oauth2) return
  await new Promise<void>((resolve) => oauth2.revoke(token, () => resolve()))
}

export function hasAccessToken(): boolean {
  return accessToken !== null && Date.now() < accessToken.expiresAt
}

/** Test-only: drop every cached GIS object between tests. */
export function resetGoogleAuthForTests(): void {
  gisPromise = null
  tokenClient = null
  tokenClientId = ''
  accessToken = null
  inflight = null
  waiter = null
}
