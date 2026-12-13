import { SHEET_TITLE } from './config'
import { googleFetch } from './google-fetch'
import { SYNC_TABLES, headerRow, type Cell, type SyncTable } from './rows'

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets'
const DRIVE = 'https://www.googleapis.com/drive/v3'
const SPREADSHEET_MIME = 'application/vnd.google-apps.spreadsheet'

function headerRowData(table: SyncTable) {
  return {
    startRow: 0,
    startColumn: 0,
    rowData: [{ values: headerRow(table).map((name) => ({ userEnteredValue: { stringValue: name } })) }],
  }
}

/** Find "BUMs Data" among files this app created (drive.file can see nothing else). */
export async function findSpreadsheet(): Promise<string | null> {
  const query = `name = '${SHEET_TITLE}' and mimeType = '${SPREADSHEET_MIME}' and trashed = false`
  const params = new URLSearchParams({
    q: query,
    spaces: 'drive',
    fields: 'files(id,name)',
    orderBy: 'createdTime',
    pageSize: '10',
  })
  const data = await googleFetch<{ files?: { id: string }[] }>(`${DRIVE}/files?${params}`)
  return data.files?.[0]?.id ?? null
}

/** Create the spreadsheet with one tab per table and the contract header row. */
export async function createSpreadsheet(): Promise<string> {
  const data = await googleFetch<{ spreadsheetId: string }>(SHEETS, {
    method: 'POST',
    body: {
      properties: { title: SHEET_TITLE },
      sheets: SYNC_TABLES.map((table) => ({
        properties: { title: table },
        data: [headerRowData(table)],
      })),
    },
  })
  return data.spreadsheetId
}

/** Add any tab the user deleted from an existing sheet, so reads never fail on a missing range. */
export async function ensureTabs(spreadsheetId: string): Promise<void> {
  const data = await googleFetch<{ sheets?: { properties?: { title?: string } }[] }>(
    `${SHEETS}/${spreadsheetId}?fields=sheets.properties.title`,
  )
  const existing = new Set((data.sheets ?? []).map((sheet) => sheet.properties?.title))
  const missing = SYNC_TABLES.filter((table) => !existing.has(table))
  if (missing.length === 0) return
  await googleFetch(`${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    body: { requests: missing.map((table) => ({ addSheet: { properties: { title: table } } })) },
  })
  await batchUpdateValues(
    spreadsheetId,
    missing.map((table) => ({ range: `${table}!A1`, values: [headerRow(table)] })),
  )
}

/** Every tab's cells (row 1 = header), unformatted so numbers and booleans keep their types. */
export async function readAllTabs(spreadsheetId: string): Promise<Record<SyncTable, unknown[][]>> {
  const params = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', majorDimension: 'ROWS' })
  for (const table of SYNC_TABLES) params.append('ranges', table)
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
  )
  const result = {} as Record<SyncTable, unknown[][]>
  SYNC_TABLES.forEach((table, index) => {
    result[table] = data.valueRanges?.[index]?.values ?? []
  })
  return result
}

export async function batchUpdateValues(
  spreadsheetId: string,
  data: { range: string; values: Cell[][] }[],
): Promise<void> {
  if (data.length === 0) return
  await googleFetch(`${SHEETS}/${spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    body: { valueInputOption: 'RAW', data },
  })
}

export async function appendRows(spreadsheetId: string, table: SyncTable, rows: Cell[][]): Promise<void> {
  if (rows.length === 0) return
  const params = new URLSearchParams({ valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' })
  await googleFetch(`${SHEETS}/${spreadsheetId}/values/${table}!A1:append?${params}`, {
    method: 'POST',
    body: { values: rows },
  })
}

/** The signed-in account's email, for display only. */
export async function fetchAccountEmail(): Promise<string | null> {
  const data = await googleFetch<{ user?: { emailAddress?: string } }>(
    `${DRIVE}/about?fields=user(emailAddress)`,
  )
  return data.user?.emailAddress ?? null
}
