import { describe, expect, it } from 'vitest'
import {
  autoEndParts,
  closestYear,
  EMPTY_PARTS,
  INCOMPLETE_DATE_TIME,
  INVALID_DATE,
  isCompleteDay,
  isCompleteMonth,
  partsFromIso,
  readParts,
  withSuggestedYear,
  type DateTimeParts,
} from './dateTimeParts'

const TODAY = new Date(2026, 11, 4, 9, 0) // Fri 4 Dec 2026
const parts = (day: string, month: string, year: string, time: string, yearTyped = true): DateTimeParts => {
  const [hour = '', minute = ''] = time.split(':')
  return { day, month, year, hour, minute, yearTyped }
}

describe('closestYear', () => {
  it.each([
    [1, null, 2027],
    [11, null, 2026],
    [12, null, 2026],
    [6, null, 2027], // tie: six months either way, the future wins
    [5, null, 2027], // five months ahead vs seven back
    [7, null, 2026], // five months back vs seven ahead
    [1, 15, 2027],
    [12, 4, 2026], // today
    [12, 31, 2026],
    [6, 4, 2027], // 182 days ahead vs 183 back
    [6, 5, 2026], // 182 days back vs 183 ahead
    [6, 3, 2027], // 184 days back vs 181 ahead
  ])('month %s, day %s -> %s', (month, day, year) => {
    expect(closestYear(month, day, TODAY)).toBe(year)
  })

  it('prefers the future on an exact tie in days', () => {
    // Across a leap year: 2 Jul 2027 and 2 Jul 2028 are both 183 days from 1 Jan 2028.
    expect(closestYear(7, 2, new Date(2028, 0, 1))).toBe(2028)
    expect(closestYear(7, 3, new Date(2028, 0, 1))).toBe(2027)
  })

  it('falls back to the month alone for a day those years never have', () => {
    expect(closestYear(2, 29, TODAY)).toBe(2027) // 2025-2027 have no 29 Feb; Feb is 2 months ahead
    expect(closestYear(2, 29, new Date(2028, 5, 1))).toBe(2028)
  })
})

describe('day and month completeness', () => {
  it('completes a day at two digits or at 4-9', () => {
    expect(['0', '1', '2', '3'].map(isCompleteDay)).toEqual([false, false, false, false])
    expect(['4', '9', '01', '31'].map(isCompleteDay)).toEqual([true, true, true, true])
  })

  it('completes a month at two digits or at 2-9', () => {
    expect(['0', '1'].map(isCompleteMonth)).toEqual([false, false])
    expect(['2', '9', '01', '12'].map(isCompleteMonth)).toEqual([true, true, true, true])
  })
})

describe('withSuggestedYear', () => {
  it('fills the year only while the user has not typed one', () => {
    expect(withSuggestedYear(parts('', '01', '', '', false), TODAY).year).toBe('2027')
    expect(withSuggestedYear(parts('', '01', '2030', '', true), TODAY).year).toBe('2030')
    expect(withSuggestedYear(parts('', '13', '', '', false), TODAY).year).toBe('')
  })
})

describe('readParts', () => {
  it('reads all-empty parts as no value', () => {
    expect(readParts(EMPTY_PARTS)).toEqual({ iso: null, error: null })
  })

  it('builds the ISO instant from local time', () => {
    expect(readParts(parts('29', '10', '2026', '13:05'))).toEqual({ iso: new Date(2026, 9, 29, 13, 5).toISOString(), error: null })
    expect(readParts(parts('4', '7', '2026', '09:00')).iso).toBe(new Date(2026, 6, 4, 9).toISOString())
  })

  it('reports a partly filled value', () => {
    expect(readParts(parts('29', '10', '2026', '')).error).toBe(INCOMPLETE_DATE_TIME)
    expect(readParts(parts('', '', '', '13:00')).error).toBe(INCOMPLETE_DATE_TIME)
    expect(readParts(parts('29', '10', '26', '13:00')).error).toBe(INCOMPLETE_DATE_TIME)
  })

  it('reports dates that do not exist', () => {
    expect(readParts(parts('31', '02', '2026', '13:00')).error).toBe(INVALID_DATE)
    expect(readParts(parts('29', '02', '2027', '13:00')).error).toBe(INVALID_DATE)
    expect(readParts(parts('00', '05', '2026', '13:00')).error).toBe(INVALID_DATE)
    expect(readParts(parts('10', '13', '2026', '13:00')).error).toBe(INVALID_DATE)
    expect(readParts(parts('29', '02', '2028', '13:00')).error).toBeNull()
  })

  it('round-trips a loaded value', () => {
    const iso = new Date(2026, 9, 29, 13, 0).toISOString()
    expect(readParts(partsFromIso(iso)).iso).toBe(iso)
    expect(partsFromIso(null)).toEqual(EMPTY_PARTS)
  })
})

describe('autoEndParts', () => {
  const start = parts('29', '10', '2026', '13:00')
  const startWithoutTime = parts('29', '10', '2026', '')

  it('sets an empty end to the start plus 30 minutes when the start has just become complete', () => {
    expect(autoEndParts(startWithoutTime, start, EMPTY_PARTS)).toEqual(parts('29', '10', '2026', '13:30'))
    expect(autoEndParts(EMPTY_PARTS, parts('31', '12', '2026', '23:45'), EMPTY_PARTS)).toEqual(parts('01', '01', '2027', '00:15'))
  })

  it('leaves a non-empty end alone', () => {
    const end = parts('29', '10', '2026', '', false)
    expect(autoEndParts(startWithoutTime, start, end)).toBe(end)
  })

  it('does nothing when the start was already complete, or is not complete yet', () => {
    expect(autoEndParts(start, parts('29', '10', '2026', '14:00'), EMPTY_PARTS)).toBe(EMPTY_PARTS)
    expect(autoEndParts(EMPTY_PARTS, startWithoutTime, EMPTY_PARTS)).toBe(EMPTY_PARTS)
    expect(autoEndParts(startWithoutTime, parts('31', '02', '2026', '13:00'), EMPTY_PARTS)).toBe(EMPTY_PARTS)
  })
})
