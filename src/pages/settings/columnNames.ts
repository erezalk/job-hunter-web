import type { ApplicationStatus } from '../../api/applications'

export const COLUMN_NAME_MAX_LENGTH = 100

/** The name a column shows for a typed value: the trimmed text, or the default name when blank. */
export function displayedName(status: ApplicationStatus, value: string): string {
  return value.trim() || status.defaultLabel
}

/**
 * Client-side copy of the server's rules, per status code: at most 100
 * characters, and no two columns showing the same name (ignoring case).
 */
export function columnNameErrors(statuses: ApplicationStatus[], draft: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {}
  const byName = new Map<string, ApplicationStatus[]>()
  for (const status of statuses) {
    const name = displayedName(status, draft[status.code] ?? '')
    if (name.length > COLUMN_NAME_MAX_LENGTH) {
      errors[status.code] = `Use at most ${COLUMN_NAME_MAX_LENGTH} characters.`
    }
    const key = name.toLowerCase()
    byName.set(key, [...(byName.get(key) ?? []), status])
  }
  for (const sameName of byName.values()) {
    if (sameName.length < 2) continue
    for (const status of sameName) {
      errors[status.code] ??= `Another column is already named “${displayedName(status, draft[status.code] ?? '')}”.`
    }
  }
  return errors
}

/**
 * The PUT body's labels: every status, with its custom name, or blank when the
 * column uses its default name (blank tells the server to remove the custom one).
 */
export function columnLabelsPayload(statuses: ApplicationStatus[], draft: Record<string, string>): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const status of statuses) {
    const name = displayedName(status, draft[status.code] ?? '')
    labels[status.code] = name === status.defaultLabel ? '' : name
  }
  return labels
}
