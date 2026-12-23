// Test-only: an in-memory stand-in for the Drive + Sheets endpoints and the GIS global.
// It behaves like RAW writes read back with UNFORMATTED_VALUE (trailing empty cells omitted).
import type { GisOauth2, GisTokenResponse } from './google'

export interface FakeGoogle {
  fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  tabs: Map<string, unknown[][]>
  sheetId: string | null
  requests: { method: string; path: string }[]
  /** Answer the next N Google API calls with 401. */
  unauthorizedNext: number
  /** Make every call fail as if offline. */
  offline: boolean
  /** The account the Drive "about" call reports. */
  email: string
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function trimRow(row: unknown[]): unknown[] {
  const copy = [...row]
  while (copy.length > 0 && (copy[copy.length - 1] === '' || copy[copy.length - 1] === undefined)) copy.pop()
  return copy
}

export function createFakeGoogle(email = 'owner@example.com'): FakeGoogle {
  const fake: FakeGoogle = {
    tabs: new Map(),
    sheetId: null,
    requests: [],
    unauthorizedNext: 0,
    offline: false,
    email,
    fetch: async (input, init) => {
      if (fake.offline) throw new TypeError('Failed to fetch')
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
      const method = init?.method ?? 'GET'
      fake.requests.push({ method, path: url.pathname })
      if (fake.unauthorizedNext > 0) {
        fake.unauthorizedNext -= 1
        return json({ error: { message: 'Invalid Credentials' } }, 401)
      }
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      const path = decodeURIComponent(url.pathname)

      if (path === '/drive/v3/about') return json({ user: { emailAddress: fake.email } })
      if (path === '/drive/v3/files') return json({ files: fake.sheetId ? [{ id: fake.sheetId }] : [] })

      if (path === '/v4/spreadsheets' && method === 'POST') {
        fake.sheetId = 'sheet-1'
        for (const sheet of body.sheets as {
          properties: { title: string }
          data: { rowData: { values: { userEnteredValue: { stringValue: string } }[] }[] }[]
        }[]) {
          const header = sheet.data[0].rowData[0].values.map((cell) => cell.userEnteredValue.stringValue)
          fake.tabs.set(sheet.properties.title, [header])
        }
        return json({ spreadsheetId: fake.sheetId })
      }

      const prefix = `/v4/spreadsheets/${fake.sheetId}`
      if (!fake.sheetId || !path.startsWith(prefix)) return json({ error: { message: 'Not found' } }, 404)
      const rest = path.slice(prefix.length)

      if (rest === '' && method === 'GET') {
        return json({ sheets: [...fake.tabs.keys()].map((title) => ({ properties: { title } })) })
      }
      if (rest === ':batchUpdate') {
        for (const request of body.requests as { addSheet: { properties: { title: string } } }[]) {
          fake.tabs.set(request.addSheet.properties.title, [])
        }
        return json({})
      }
      if (rest === '/values:batchGet') {
        const valueRanges = url.searchParams.getAll('ranges').map((range) => {
          const rows = fake.tabs.get(range)
          if (!rows) throw new Error(`missing tab ${range}`)
          return { range, values: rows.map(trimRow) }
        })
        return json({ valueRanges })
      }
      if (rest === '/values:batchUpdate') {
        expectRaw(body.valueInputOption)
        for (const item of body.data as { range: string; values: unknown[][] }[]) {
          const [tab, cell] = item.range.split('!')
          const row = Number(cell.replace(/^A/, ''))
          const rows = fake.tabs.get(tab)
          if (!rows) return json({ error: { message: 'bad range' } }, 400)
          rows[row - 1] = item.values[0]
        }
        return json({})
      }
      const append = rest.match(/^\/values\/(\w+)!A1:append$/)
      if (append) {
        expectRaw(url.searchParams.get('valueInputOption'))
        const rows = fake.tabs.get(append[1])
        if (!rows) return json({ error: { message: 'bad range' } }, 400)
        rows.push(...(body.values as unknown[][]))
        return json({})
      }
      return json({ error: { message: `unhandled ${method} ${path}` } }, 400)
    },
  }
  return fake
}

function expectRaw(option: unknown) {
  if (option !== 'RAW') throw new Error(`expected RAW, got ${String(option)}`)
}

export interface FakeGis {
  oauth2: GisOauth2
  prompts: (string | undefined)[]
  revoked: string[]
  /** How the next popups end: granted, a GIS error type, or no callback at all. */
  outcome: 'grant' | 'popup_closed' | 'popup_failed_to_open' | 'silent'
}

/** Install a GIS stub on window.google that grants a token immediately unless told otherwise. */
export function installFakeGis(): FakeGis {
  const fakeGis: FakeGis = {
    prompts: [],
    revoked: [],
    outcome: 'grant',
    oauth2: {
      initTokenClient: (config) => ({
        requestAccessToken: (overrides) => {
          fakeGis.prompts.push(overrides?.prompt)
          if (fakeGis.outcome === 'silent') return
          if (fakeGis.outcome !== 'grant') {
            config.error_callback?.({ type: fakeGis.outcome })
            return
          }
          const response: GisTokenResponse = {
            access_token: `token-${fakeGis.prompts.length}`,
            expires_in: 3600,
            scope: config.scope,
          }
          config.callback(response)
        },
      }),
      revoke: (token, done) => {
        fakeGis.revoked.push(token)
        done?.()
      },
      hasGrantedAllScopes: (response, ...scopes) =>
        scopes.every((scope) => (response.scope ?? '').split(' ').includes(scope)),
    },
  }
  ;(window as { google?: unknown }).google = { accounts: { oauth2: fakeGis.oauth2 } }
  return fakeGis
}

export function removeFakeGis(): void {
  delete (window as { google?: unknown }).google
}
