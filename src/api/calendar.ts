import { apiClient } from './client'

export interface CalendarWeek {
  key: 'next' | 'current' | 'previous'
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
  never: string[]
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
