// The parts of a DateTimeField exactly as typed: day / month / year and hour : minute
// digits, all empty until typed. `yearTyped` is true once the year is the user's own
// (typed, or loaded from a saved value) and must not be auto-filled.
export interface DateTimeParts {
  day: string
  month: string
  year: string
  hour: string
  minute: string
  yearTyped: boolean
}

export const EMPTY_PARTS: DateTimeParts = { day: '', month: '', year: '', hour: '', minute: '', yearTyped: false }

export const INCOMPLETE_DATE_TIME = 'Enter the day, month, year and time'
export const INVALID_DATE = 'Not a valid date'

const MINUTE = 60_000
const DAY = 86_400_000

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

// A day is complete at two digits, or at one digit no valid day continues (4-9).
export function isCompleteDay(day: string): boolean {
  return /^\d{2}$/.test(day) || /^[4-9]$/.test(day)
}

// A month is complete at two digits, or at one digit no valid month continues (2-9).
export function isCompleteMonth(month: string): boolean {
  return /^\d{2}$/.test(month) || /^[2-9]$/.test(month)
}

// An hour is complete at two digits, or at one digit no valid hour continues (3-9).
export function isCompleteHour(hour: string): boolean {
  return /^\d{2}$/.test(hour) || /^[3-9]$/.test(hour)
}

/**
 * The year (previous, current or next) that puts the date closest to `today`.
 * With a day the distance is in days; with only a month (or a day that month
 * never has in those years, like 29/02) it is in whole months. On an exact tie
 * the future wins, e.g. on 4 Dec 2026 a bare June is 2027 (six months either way).
 */
export function closestYear(month: number, day: number | null, today: Date): number {
  const thisYear = today.getFullYear()
  const candidates = [thisYear - 1, thisYear, thisYear + 1]
  const withDay = day !== null ? candidates.filter((y) => day >= 1 && day <= daysInMonth(y, month)) : []
  const distance =
    withDay.length > 0
      ? (y: number) => Math.round((Date.UTC(y, month - 1, day!) - Date.UTC(thisYear, today.getMonth(), today.getDate())) / DAY)
      : (y: number) => y * 12 + month - 1 - (thisYear * 12 + today.getMonth())
  let best = withDay.length > 0 ? withDay[0] : candidates[0]
  for (const year of withDay.length > 0 ? withDay : candidates) {
    const d = distance(year)
    const bestD = distance(best)
    if (Math.abs(d) < Math.abs(bestD) || (Math.abs(d) === Math.abs(bestD) && d > bestD)) best = year
  }
  return best
}

/** The parts with the year auto-filled from the day and month, unless the user owns the year or the month is not a month yet. */
export function withSuggestedYear(parts: DateTimeParts, today: Date): DateTimeParts {
  const month = Number(parts.month)
  if (parts.yearTyped || parts.month === '' || !Number.isInteger(month) || month < 1 || month > 12) return parts
  const day = parts.day === '' ? null : Number(parts.day)
  return { ...parts, year: String(closestYear(month, day, today)) }
}

export function isEmptyParts(parts: DateTimeParts): boolean {
  return !parts.day && !parts.month && !parts.year && !parts.hour && !parts.minute
}

/**
 * The value the parts stand for, as an ISO instant built from local time (as
 * the old datetime-local input was): null when every part is empty, otherwise
 * either an ISO string or the reason it is not a date yet.
 */
export function readParts(parts: DateTimeParts): { iso: string | null; error: string | null } {
  if (isEmptyParts(parts)) return { iso: null, error: null }
  // The minute needs both digits, so a time is never complete halfway through typing it.
  if (!parts.day || !parts.month || !/^\d{4}$/.test(parts.year) || !/^\d{1,2}$/.test(parts.hour) || !/^\d{2}$/.test(parts.minute)) {
    return { iso: null, error: INCOMPLETE_DATE_TIME }
  }
  const [day, month, year] = [Number(parts.day), Number(parts.month), Number(parts.year)]
  const [hours, minutes] = [Number(parts.hour), Number(parts.minute)]
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month) || hours > 23 || minutes > 59) {
    return { iso: null, error: INVALID_DATE }
  }
  return { iso: new Date(year, month - 1, day, hours, minutes).toISOString(), error: null }
}

/** The parts showing a point in time (local time); the year counts as the user's own. */
export function partsFromDate(date: Date): DateTimeParts {
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    day: pad(date.getDate()),
    month: pad(date.getMonth() + 1),
    year: String(date.getFullYear()),
    hour: pad(date.getHours()),
    minute: pad(date.getMinutes()),
    yearTyped: true,
  }
}

export function partsFromIso(iso: string | null | undefined): DateTimeParts {
  return iso ? partsFromDate(new Date(iso)) : EMPTY_PARTS
}

export const AUTO_END_MINUTES = 30

/**
 * The end after the start changed: when the start has just become a complete,
 * valid date and time and the end is still empty, the end becomes the start
 * plus 30 minutes; otherwise the end is left as it is.
 */
export function autoEndParts(previousStart: DateTimeParts, nextStart: DateTimeParts, end: DateTimeParts): DateTimeParts {
  const before = readParts(previousStart).iso
  const after = readParts(nextStart).iso
  if (before !== null || after === null || !isEmptyParts(end)) return end
  return partsFromDate(new Date(Date.parse(after) + AUTO_END_MINUTES * MINUTE))
}
