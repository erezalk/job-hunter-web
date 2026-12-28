import type { CalendarEvent } from '../api/calendar'

// Grid geometry, as on the interview calendar page.
export const START_HOUR = 8
export const END_HOUR = 19
export const HOUR_HEIGHT = 48
// A short entry grows to this height when the time below it is free.
export const MIN_HEIGHT = 40

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// A cancelled meeting: its outcome says "cancelled" (either spelling, any case).
// The calendar draws it as a dashed outline.
export function isCancelled(event: Pick<CalendarEvent, 'outcome'>): boolean {
  return /cancel{1,2}ed/i.test(event.outcome ?? '')
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "14:30" → 14.5 */
export function toHours(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h + m / 60
}

function isoDate(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`)
}

export function addDays(iso: string, days: number): string {
  const d = isoDate(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** "2026-12-06" → "6 Dec" */
export function formatDay(iso: string): string {
  const d = isoDate(iso)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** The seven dates of the week starting on `start` (a Sunday). */
export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** "Sun 6 Dec – Sat 12 Dec 2026 · 3 interviews" */
export function weekRangeLabel(start: string, count: number): string {
  const end = addDays(start, 6)
  return `Sun ${formatDay(start)} – Sat ${formatDay(end)} ${isoDate(end).getUTCFullYear()} · ${count} interview${count === 1 ? '' : 's'}`
}

/** "14:00–15:00", or just "14:00" when the meeting has no end. */
export function timeRange(event: Pick<CalendarEvent, 'start' | 'end'>): string {
  return event.end ? `${event.start}–${event.end}` : event.start
}

// A meeting without an end takes half an hour on the grid.
function endHours(event: Pick<CalendarEvent, 'start' | 'end'>): number {
  return event.end ? toHours(event.end) : toHours(event.start) + 0.5
}

export interface PlacedEvent {
  event: CalendarEvent
  // Column within its overlap group, and how many columns the group has.
  col: number
  cols: number
  // "Company (start–end)" of every meeting it overlaps.
  clashes: string[]
  top: number
  height: number
  // Squeezed by the next appointment: one line, start time only.
  compact: boolean
}

/**
 * One day's meetings on the grid: overlapping meetings sit side by side and
 * know what they clash with; a meeting shorter than MIN_HEIGHT grows to it
 * unless another meeting starts inside that space, in which case it keeps
 * its own height and is drawn compact. Sorted by start, longer first.
 */
export function layoutDay(events: CalendarEvent[]): PlacedEvent[] {
  const items = events
    .map((event) => ({ event, s: toHours(event.start), e: endHours(event), col: 0, cols: 1, clashes: [] as string[] }))
    .sort((a, b) => a.s - b.s || b.e - a.e)

  // Only meetings that still take place can conflict: not cancelled ones, and not those of
  // Archived ("process cancelled") tickets. They are still placed side by side.
  const takesPlace = (event: CalendarEvent) => !isCancelled(event) && !event.archived
  for (const a of items) {
    for (const b of items) {
      if (a !== b && takesPlace(a.event) && takesPlace(b.event) && a.s < b.e && b.s < a.e) {
        a.clashes.push(`${b.event.company} (${timeRange(b.event)})`)
      }
    }
  }

  let group: typeof items = []
  let groupEnd = -1
  const flush = () => {
    const cols = Math.max(...group.map((g) => g.col)) + 1
    for (const g of group) g.cols = cols
    group = []
  }
  for (const item of items) {
    if (group.length > 0 && item.s >= groupEnd) flush()
    const used = group.filter((g) => g.e > item.s).map((g) => g.col)
    while (used.includes(item.col)) item.col++
    group.push(item)
    groupEnd = Math.max(groupEnd, item.e)
  }
  if (group.length > 0) flush()

  return items.map((item) => {
    const natural = (item.e - item.s) * HOUR_HEIGHT
    const growEnd = item.s + MIN_HEIGHT / HOUR_HEIGHT
    const compact = natural < MIN_HEIGHT && items.some((o) => o !== item && o.s >= item.e && o.s < growEnd)
    return {
      event: item.event,
      col: item.col,
      cols: item.cols,
      clashes: item.clashes,
      top: (item.s - START_HOUR) * HOUR_HEIGHT,
      height: compact ? natural : Math.max(natural, MIN_HEIGHT),
      compact,
    }
  })
}

export interface WeekLayout {
  dates: string[]
  // The week's meetings in the server's order (for the details list).
  events: CalendarEvent[]
  // Per date, that day's placed meetings.
  days: PlacedEvent[][]
  clashesOf: (event: CalendarEvent) => string[]
  // The grid's last hour: END_HOUR, or later when a meeting that week runs past it.
  endHour: number
}

export function layoutWeek(start: string, allEvents: CalendarEvent[]): WeekLayout {
  const dates = weekDates(start)
  const events = allEvents.filter((e) => dates.includes(e.date))
  const days = dates.map((d) => layoutDay(events.filter((e) => e.date === d)))
  const clashes = new Map(days.flat().map((p) => [p.event, p.clashes]))
  const lastEnd = Math.max(END_HOUR, ...days.flat().map((p) => START_HOUR + (p.top + p.height) / HOUR_HEIGHT))
  return { dates, events, days, clashesOf: (event) => clashes.get(event) ?? [], endHour: Math.min(24, Math.ceil(lastEnd)) }
}
