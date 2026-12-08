import { fireEvent, screen, within } from '@testing-library/react'

// Helpers for a DateTimeField, addressed by its group label ("Scheduled at"), that read
// and write the same "YYYY-MM-DDTHH:MM" text the old datetime-local inputs used.

export type DateTimePartName = 'Day' | 'Month' | 'Year' | 'Hour' | 'Minute'
const PART_NAMES: DateTimePartName[] = ['Day', 'Month', 'Year', 'Hour', 'Minute']

export const dateTimeGroup = (label: string) => screen.getByRole('group', { name: label })

export const dateTimePart = (label: string, part: DateTimePartName) =>
  within(dateTimeGroup(label)).getByLabelText(part) as HTMLInputElement

/** Types every part like a user would, in field order; '' empties every part. */
export function setDateTime(label: string, value: string) {
  if (value === '') {
    for (const part of PART_NAMES) fireEvent.change(dateTimePart(label, part), { target: { value: '' } })
    return
  }
  const [, year, month, day, hour, minute] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)!
  fireEvent.change(dateTimePart(label, 'Day'), { target: { value: day } })
  fireEvent.change(dateTimePart(label, 'Month'), { target: { value: month } })
  fireEvent.change(dateTimePart(label, 'Year'), { target: { value: year } })
  fireEvent.change(dateTimePart(label, 'Hour'), { target: { value: hour } })
  fireEvent.change(dateTimePart(label, 'Minute'), { target: { value: minute } })
}

/** The field as "YYYY-MM-DDTHH:MM", '' when every part is empty, or the raw parts when partly filled. */
export function dateTimeValue(label: string): string {
  const [day, month, year, hour, minute] = PART_NAMES.map((p) => dateTimePart(label, p).value)
  if (!day && !month && !year && !hour && !minute) return ''
  return `${year}-${month}-${day}T${hour}:${minute}`
}
