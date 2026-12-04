import type { ApplicationStatus } from '../api/applications'

// What GET /api/application-statuses returns for a user without custom column names.
export const APPLICATION_STATUSES: ApplicationStatus[] = [
  ['NEW', 'New'],
  ['CV_SENT', 'CV Sent'],
  ['INTERVIEW_PROCESS', 'Interview'],
  ['OFFER', 'Offer'],
  ['REJECTED', 'Rejected'],
  ['ARCHIVED', 'Archived'],
  ['LOW_MATCH', 'Low Match'],
].map(([code, label], i) => ({ code, label, defaultLabel: label, sortOrder: (i + 1) * 10, terminal: false }))

/** One status as embedded in an application, optionally with a custom column name. */
export function applicationStatus(code: string, label?: string): ApplicationStatus {
  const status = APPLICATION_STATUSES.find((s) => s.code === code)!
  return { ...status, label: label ?? status.label }
}
