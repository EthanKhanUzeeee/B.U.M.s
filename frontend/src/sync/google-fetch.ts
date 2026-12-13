import { AuthRequiredError, GoogleApiError, NetworkError } from './errors'
import { clearAccessToken, getAccessToken } from './google'

export interface GoogleFetchInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
}

async function send(url: string, init: GoogleFetchInit, token: string): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  try {
    return await fetch(url, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new NetworkError()
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string } }
    if (data.error?.message) return data.error.message
  } catch {
    // Body was not JSON; fall back to the status text.
  }
  return response.statusText || `Google returned ${response.status}`
}

/**
 * The only way the app talks to Google APIs: adds the bearer token, and on a 401 re-requests the
 * token once (silently) before giving up with AuthRequiredError.
 */
export async function googleFetch<T>(url: string, init: GoogleFetchInit = {}): Promise<T> {
  let response = await send(url, init, await getAccessToken())
  if (response.status === 401) {
    clearAccessToken()
    response = await send(url, init, await getAccessToken())
    if (response.status === 401) {
      clearAccessToken()
      throw new AuthRequiredError('Google sign-in expired. Sign in again to sync.')
    }
  }
  if (!response.ok) throw new GoogleApiError(response.status, await errorMessage(response))
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
