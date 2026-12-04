import { useQuery } from '@tanstack/react-query'
import { fetchApplicationStatuses, type ApplicationStatus } from '../api/applications'

export interface BoardColumnDef {
  code: string
  label: string
}

// Board columns are the backend's application statuses: GET /api/application-statuses
// is the single source of their order and names (the user's own column names
// from Settings → Board included), so no status name is written in the UI code.
export const APPLICATION_STATUSES_QUERY_KEY = ['applicationStatuses']

function bySortOrder(statuses: ApplicationStatus[]): ApplicationStatus[] {
  return [...statuses].sort((a, b) => a.sortOrder - b.sortOrder)
}

/** The Board columns in display order, with their current names. */
export function useApplicationStatuses() {
  return useQuery({ queryKey: APPLICATION_STATUSES_QUERY_KEY, queryFn: fetchApplicationStatuses, select: bySortOrder })
}

/** A status's current column name; `fallback` (or the code) until the statuses have loaded. */
export function statusLabel(statuses: ApplicationStatus[] | undefined, code: string, fallback?: string): string {
  return statuses?.find((s) => s.code === code)?.label ?? fallback ?? code
}

// Low Match is an optional column: hidden unless the user turns it on in
// Settings → Board. Applications in it keep their status either way.
export const DEFAULT_VISIBLE_COLUMN_CODES: string[] = ['NEW', 'CV_SENT', 'INTERVIEW_PROCESS', 'OFFER', 'REJECTED', 'ARCHIVED']
