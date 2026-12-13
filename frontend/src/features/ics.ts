export interface IcsOptions {
  /** Defaults to now; sets the first occurrence date and DTSTAMP. */
  now?: Date
  /** Defaults to a random UUID. */
  uid?: string
}

const pad = (n: number) => String(n).padStart(2, '0')

function icsLocalDateTime(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`
}

function icsUtcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

/**
 * Build an iCalendar file with one daily 10-minute "BUMs check-in" event at `checkinTime` (HH:MM).
 */
export function buildDailyReminderIcs(
  checkinTime: string,
  appUrl: string,
  options: IcsOptions = {},
): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(checkinTime)
  if (!match) throw new Error(`Invalid check-in time: "${checkinTime}"`)
  const now = options.now ?? new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(match[1]), Number(match[2]))

  // Floating local time (no Z/TZID) so the reminder follows the phone's own timezone.
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BUMs//Check-in reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${options.uid ?? crypto.randomUUID()}@bums`,
    `DTSTAMP:${icsUtcStamp(now)}`,
    `DTSTART:${icsLocalDateTime(start)}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:BUMs check-in',
    'DESCRIPTION:60-second evening check-in',
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:BUMs check-in',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  // RFC 5545 requires CRLF line endings.
  return `${lines.join('\r\n')}\r\n`
}
