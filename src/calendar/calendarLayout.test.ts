import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../api/calendar'
import { addDays, layoutDay, layoutWeek, MIN_HEIGHT, weekDates, weekRangeLabel, isCancelled } from './calendarLayout'

let nextId = 1
function meeting(company: string, start: string, end: string | null, date = '2026-12-09'): CalendarEvent {
  const id = nextId++
  return {
    applicationId: id, stageId: id, company, jobTitle: 'Engineer', stage: 'Interview', date, start, end,
    interviewers: '', where: '', outcome: '', archived: false, colorKey: null,
  }
}

const byCompany = (placed: ReturnType<typeof layoutDay>) => Object.fromEntries(placed.map((p) => [p.event.company, p]))

describe('layoutDay: overlaps', () => {
  it('puts overlapping meetings side by side and records what each clashes with', () => {
    const day = byCompany(layoutDay([meeting('B', '10:30', '11:30'), meeting('A', '10:00', '11:00'), meeting('C', '13:00', '14:00')]))

    expect([day.A.col, day.A.cols]).toEqual([0, 2])
    expect([day.B.col, day.B.cols]).toEqual([1, 2])
    expect(day.A.clashes).toEqual(['B (10:30–11:30)'])
    expect(day.B.clashes).toEqual(['A (10:00–11:00)'])
    expect([day.C.col, day.C.cols, day.C.clashes]).toEqual([0, 1, []])
  })

  it('records no clash with a cancelled meeting or one of an Archived ticket, but still places them side by side', () => {
    const cancelled = { ...meeting('Wiz', '10:00', '11:00'), outcome: 'Cancelled' }
    const archived = { ...meeting('Guesty', '10:00', '11:00'), archived: true }
    const day = byCompany(layoutDay([meeting('Lemonade', '10:00', '11:00'), cancelled, archived]))
    expect([day.Lemonade.clashes, day.Wiz.clashes, day.Guesty.clashes]).toEqual([[], [], []])
    expect(day.Lemonade.cols).toBe(3)
  })

  it('reuses a free column inside one overlap group', () => {
    // A covers 10–12; B 10–10:30 and C 11–11:30 both overlap A but not each other.
    const day = byCompany(layoutDay([meeting('A', '10:00', '12:00'), meeting('B', '10:00', '10:30'), meeting('C', '11:00', '11:30')]))
    expect([day.A.col, day.B.col, day.C.col]).toEqual([0, 1, 1])
    expect(day.C.cols).toBe(2)
  })

  it('treats back-to-back meetings as no clash, and a meeting without an end as half an hour', () => {
    const day = byCompany(layoutDay([meeting('A', '10:00', null), meeting('B', '10:30', '11:00')]))
    expect(day.A.clashes).toEqual([])
    expect(day.A.cols).toBe(1)
  })

  it('places meetings at 48px per hour from 08:00', () => {
    const [placed] = layoutDay([meeting('A', '09:30', '11:00')])
    expect(placed.top).toBe(72)
    expect(placed.height).toBe(72)
  })
})

describe('layoutDay: the compact rule', () => {
  it('grows a short meeting to the minimum height when the space below is free', () => {
    const day = byCompany(layoutDay([meeting('A', '10:00', '10:30'), meeting('B', '11:00', '12:00')]))
    expect(day.A.compact).toBe(false)
    expect(day.A.height).toBe(MIN_HEIGHT)
  })

  it('keeps its own height and goes compact when the next meeting starts in that space', () => {
    const day = byCompany(layoutDay([meeting('A', '10:00', '10:30'), meeting('B', '10:30', '11:00')]))
    expect(day.A.compact).toBe(true)
    expect(day.A.height).toBe(24)
    // B has free time below it, so it grows.
    expect(day.B.compact).toBe(false)
    expect(day.B.height).toBe(MIN_HEIGHT)
  })

  it('never makes a meeting of at least the minimum height compact', () => {
    const day = byCompany(layoutDay([meeting('A', '10:00', '11:00'), meeting('B', '11:00', '11:30')]))
    expect(day.A.compact).toBe(false)
    expect(day.A.height).toBe(48)
  })
})

describe('week dates', () => {
  it('runs Sunday to Saturday, across a month and a year end', () => {
    expect(weekDates('2026-11-29')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(addDays('2026-12-27', 6)).toBe('2027-01-02')
  })

  it('labels the range and the number of interviews', () => {
    expect(weekRangeLabel('2026-12-06', 3)).toBe('Sun 6 Dec – Sat 12 Dec 2026 · 3 interviews')
    expect(weekRangeLabel('2026-12-27', 1)).toBe('Sun 27 Dec – Sat 2 Jan 2027 · 1 interview')
  })

  it("keeps only the week's meetings, in the server's order", () => {
    const inWeek = [meeting('Late', '15:00', null, '2026-12-12'), meeting('Early', '09:00', null, '2026-12-06')]
    const week = layoutWeek('2026-12-06', [...inWeek, meeting('Next week', '10:00', null, '2026-12-13')])
    expect(week.events).toEqual(inWeek)
    expect(week.days[0].map((p) => p.event.company)).toEqual(['Early'])
    expect(week.days[6].map((p) => p.event.company)).toEqual(['Late'])
  })
})

describe('isCancelled', () => {
  it('is true only when the outcome says cancelled, in either spelling and any case', () => {
    expect(isCancelled({ outcome: 'CANCELLED by them' })).toBe(true)
    expect(isCancelled({ outcome: 'Canceled' })).toBe(true)
    expect(isCancelled({ outcome: 'Passed' })).toBe(false)
    expect(isCancelled({ outcome: '' })).toBe(false)
  })
})

describe('layoutWeek: the last hour', () => {
  it('ends at 19:00 when every meeting fits', () => {
    expect(layoutWeek('2026-12-06', [meeting('A', '17:00', '18:00')]).endHour).toBe(19)
  })

  it('runs to the end of a late meeting, only in that week', () => {
    const late = meeting('Late', '20:00', '20:30', '2026-12-17')
    expect(layoutWeek('2026-12-13', [late]).endHour).toBe(21)
    expect(layoutWeek('2026-12-06', [late]).endHour).toBe(19)
  })
})
