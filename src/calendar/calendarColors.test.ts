import { describe, expect, it } from 'vitest'
import { meetingColor, MEETING_COLORS } from './calendarColors'

const PRIMARY = '#2f4b7c'

describe('meetingColor', () => {
  it("uses the company's palette color for the current theme mode", () => {
    expect(meetingColor('c2', true, 'light', PRIMARY)).toBe('#3a5bd9')
    expect(meetingColor('c2', true, 'dark', PRIMARY)).toBe('#7d97ff')
    expect(meetingColor('c-cato', true, 'light', PRIMARY)).toBe('#167a4c')
  })

  it('uses the shared color without a key, with company colors off, or for an unknown key', () => {
    expect(meetingColor(null, true, 'light', PRIMARY)).toBe(PRIMARY)
    expect(meetingColor('c2', false, 'dark', PRIMARY)).toBe(PRIMARY)
    expect(meetingColor('c99', true, 'light', PRIMARY)).toBe(PRIMARY)
  })

  it('defines every color in both modes', () => {
    expect(Object.keys(MEETING_COLORS.dark).sort()).toEqual(Object.keys(MEETING_COLORS.light).sort())
  })
})
