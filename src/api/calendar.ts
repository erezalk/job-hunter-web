import { apiClient } from './client'

export interface CalendarWeek {
  // 'next', 'current', 'previous' or 'weeks-ago-N'; the server sends only the weeks to show, newest first.
  key: string
  title: string
  // The week's Sunday, yyyy-MM-dd.
  start: string
}

export interface CalendarEvent {
  applicationId: number
  stageId: number
  company: string
  jobTitle: string
  stage: string
  // yyyy-MM-dd and HH:mm in the requested time zone.
  date: string
  start: string
  end: string | null
  interviewers: string
  where: string
  outcome: string
  archived: boolean
  // A palette key without the leading "--" (e.g. "c2"), or null when the company has none.
  colorKey: string | null
}

export interface Calendar {
  today: string
  timezone: string
  companyColors: boolean
  weeks: CalendarWeek[]
  events: CalendarEvent[]
  idle: string[]
  // Interview Process companies with a meeting ahead and 2+ past ones, as "Company (past+future)".
  advanced: string[]
  // Archived (process cancelled) companies after 3+ meetings that took place, as "Company (N)".
  advancedCancelled: string[]
  waiting: string[]
}

export const CALENDAR_QUERY_KEY = ['calendar']

export async function fetchCalendar(timezone: string): Promise<Calendar> {
  const response = await apiClient.get<Calendar>('/api/calendar', { params: { timezone } })
  return response.data
}

/** The browser's IANA time zone, e.g. "Asia/Jerusalem". */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
