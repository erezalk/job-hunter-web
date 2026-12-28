import { describe, expect, it } from 'vitest'
import type { BoardCard } from '../api/board'
import {
  EMPTY_FILTERS,
  countryOptions,
  effectiveDateRange,
  filterCards,
  hasActiveFilters,
  minStagesOptions,
  resolveFreeTextOption,
  workModelOptions,
  type BoardFilters,
} from './boardFilters'

// All dates are built from LOCAL calendar components, so the tests behave the
// same in any timezone the suite runs in. "Today" is fixed: Oct 10, 2026.
const NOW = new Date(2026, 9, 10, 15, 0)

let nextId = 1
function card(overrides: Partial<BoardCard> & { at: Date }): BoardCard {
  const { at, ...rest } = overrides
  return {
    applicationId: nextId++,
    jobId: 1,
    title: 'Engineer',
    companyName: 'Acme',
    country: null, city: null,
    workModel: null,
    statusCode: 'NEW',
    starred: false,
    stageCount: 0,
    fitScore: null,
    discoveredAt: at.toISOString(),
    ...rest,
  } as BoardCard
}

const filters = (patch: Partial<BoardFilters>): BoardFilters => ({ ...EMPTY_FILTERS, ...patch })
const day = (month: number, d: number, h = 12, m = 0) => new Date(2026, month - 1, d, h, m)
const ids = (cards: BoardCard[]) => cards.map((c) => c.applicationId)

describe('date presets (calendar days)', () => {
  it('Any time applies no date restriction', () => {
    const cards = [card({ at: day(1, 1) }), card({ at: day(10, 10) })]
    expect(filterCards(cards, EMPTY_FILTERS, NOW)).toEqual(cards)
    expect(effectiveDateRange(EMPTY_FILTERS, NOW)).toEqual({ from: '', to: '' })
  })

  it('Today keeps only today, from 00:00 to 23:59', () => {
    const start = card({ at: day(10, 10, 0, 0) })
    const end = card({ at: day(10, 10, 23, 59) })
    const yesterday = card({ at: day(10, 9, 23, 59) })
    const result = filterCards([yesterday, start, end], filters({ datePreset: 'TODAY' }), NOW)
    expect(ids(result)).toEqual([start.applicationId, end.applicationId])
  })

  it('Last 7 days is today + previous 6 calendar dates (Oct 4 - Oct 10)', () => {
    expect(effectiveDateRange(filters({ datePreset: 'LAST_7' }), NOW)).toEqual({ from: '2026-10-04', to: '2026-10-10' })
    const first = card({ at: day(10, 4, 0, 0) })
    const last = card({ at: day(10, 10, 23, 59) })
    const tooOld = card({ at: day(10, 3, 23, 59) })
    const result = filterCards([tooOld, first, last], filters({ datePreset: 'LAST_7' }), NOW)
    expect(ids(result)).toEqual([first.applicationId, last.applicationId])
  })

  it('Last 30 days is today + previous 29 calendar dates (Sep 11 - Oct 10)', () => {
    expect(effectiveDateRange(filters({ datePreset: 'LAST_30' }), NOW)).toEqual({ from: '2026-09-11', to: '2026-10-10' })
    const first = card({ at: day(9, 11, 0, 0) })
    const tooOld = card({ at: day(9, 10, 23, 59) })
    const result = filterCards([tooOld, first], filters({ datePreset: 'LAST_30' }), NOW)
    expect(ids(result)).toEqual([first.applicationId])
  })

  it('is not a rolling window: Today at 00:10 still excludes 23:50 yesterday, includes 00:05 today', () => {
    const justAfterMidnight = day(10, 10, 0, 10)
    const yesterdayLate = card({ at: day(10, 9, 23, 50) }) // 20 minutes ago
    const todayEarly = card({ at: day(10, 10, 0, 5) })
    const result = filterCards([yesterdayLate, todayEarly], filters({ datePreset: 'TODAY' }), justAfterMidnight)
    expect(ids(result)).toEqual([todayEarly.applicationId])
  })

  it('Last 7 days is not 168 hours', () => {
    const now = day(10, 10, 23, 0)
    const within168h = card({ at: day(10, 3, 23, 30) }) // 167.5 hours ago, but Oct 3
    const inCalendarWindow = card({ at: day(10, 4, 0, 10) }) // Oct 4: included
    const result = filterCards([within168h, inCalendarWindow], filters({ datePreset: 'LAST_7' }), now)
    expect(ids(result)).toEqual([inCalendarWindow.applicationId])
  })

  it('Last 30 days is not 720 hours', () => {
    const now = day(10, 10, 23, 0)
    const within720h = card({ at: day(9, 10, 23, 30) }) // 719.5 hours ago, but Sep 10
    const inCalendarWindow = card({ at: day(9, 11, 0, 10) })
    const result = filterCards([within720h, inCalendarWindow], filters({ datePreset: 'LAST_30' }), now)
    expect(ids(result)).toEqual([inCalendarWindow.applicationId])
  })

  it('crosses month and year boundaries by calendar date', () => {
    const newYear = new Date(2027, 0, 2, 10, 0)
    expect(effectiveDateRange(filters({ datePreset: 'LAST_7' }), newYear)).toEqual({ from: '2026-12-27', to: '2027-01-02' })
  })
})

describe('custom range and hidden values', () => {
  const cards = [card({ at: day(10, 1) }), card({ at: day(10, 5) }), card({ at: day(10, 9) })]

  it('Custom range keeps the existing From/To behaviour (inclusive, open ends)', () => {
    const custom = filters({ datePreset: 'CUSTOM', from: '2026-10-05', to: '2026-10-09' })
    expect(ids(filterCards(cards, custom, NOW))).toEqual([cards[1].applicationId, cards[2].applicationId])
    expect(ids(filterCards(cards, filters({ datePreset: 'CUSTOM', from: '2026-10-05' }), NOW))).toHaveLength(2)
    expect(ids(filterCards(cards, filters({ datePreset: 'CUSTOM', to: '2026-10-05' }), NOW))).toHaveLength(2)
  })

  it('switching away from Custom range stops using the old From/To values', () => {
    const stale = { from: '2026-10-05', to: '2026-10-05' }
    expect(filterCards(cards, filters({ datePreset: 'ANY', ...stale }), NOW)).toEqual(cards)
    expect(hasActiveFilters(filters({ datePreset: 'ANY', ...stale }))).toBe(false)
    expect(effectiveDateRange(filters({ datePreset: 'LAST_7', ...stale }), NOW).from).toBe('2026-10-04')
  })
})

describe('combination, clearing and ordering', () => {
  it('Date combines with Company and Starred', () => {
    const match = card({ at: day(10, 8), companyName: '1GLOBAL', starred: true })
    const wrongCompany = card({ at: day(10, 8), companyName: 'Other', starred: true })
    const notStarred = card({ at: day(10, 8), companyName: '1GLOBAL' })
    const tooOld = card({ at: day(8, 1), companyName: '1GLOBAL', starred: true })
    const active = filters({ company: '1global', datePreset: 'LAST_30', starred: true })
    expect(ids(filterCards([wrongCompany, notStarred, tooOld, match], active, NOW))).toEqual([match.applicationId])
  })

  it('a non-Any-time preset counts as active; resetting to EMPTY_FILTERS clears Date and custom values', () => {
    const active = filters({ datePreset: 'CUSTOM', from: '2026-10-01', to: '2026-10-02' })
    expect(hasActiveFilters(active)).toBe(true)
    expect(EMPTY_FILTERS.datePreset).toBe('ANY')
    expect(EMPTY_FILTERS.from).toBe('')
    expect(EMPTY_FILTERS.to).toBe('')
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
  })

  it('filtering keeps the persisted order and never mutates the input list', () => {
    const cards = [card({ at: day(10, 10) }), card({ at: day(10, 2) }), card({ at: day(10, 9) }), card({ at: day(10, 8) })]
    const before = ids(cards)
    const shown = filterCards(cards, filters({ datePreset: 'LAST_7' }), NOW)
    expect(ids(shown)).toEqual([cards[0].applicationId, cards[2].applicationId, cards[3].applicationId])
    expect(ids(cards)).toEqual(before)
    expect(ids(filterCards(cards, EMPTY_FILTERS, NOW))).toEqual(before)
  })
})

describe('work model options (derived from the tickets)', () => {
  it('lists each distinct value once, with its existing label, alphabetically', () => {
    const cards = [
      card({ at: day(10, 1), workModel: 'Remote' }),
      card({ at: day(10, 1), workModel: 'Hybrid' }),
      card({ at: day(10, 1), workModel: 'remote' }),
      card({ at: day(10, 1), workModel: '  Remote ' }),
      card({ at: day(10, 1), workModel: 'Hybrid' }),
    ]
    expect(workModelOptions(cards)).toEqual(['Hybrid', 'Remote'])
  })

  it('labels a value with its most used spelling, independent of ticket order', () => {
    const at = day(10, 1)
    const lowerFirst = [card({ at, workModel: 'remote' }), card({ at, workModel: 'Remote' }), card({ at, workModel: 'Remote' })]
    expect(workModelOptions(lowerFirst)).toEqual(['Remote'])
    expect(workModelOptions([...lowerFirst].reverse())).toEqual(['Remote'])
    const mostlyLower = [card({ at, workModel: 'HYBRID' }), card({ at, workModel: 'hybrid' }), card({ at, workModel: 'hybrid' })]
    expect(workModelOptions(mostlyLower)).toEqual(['hybrid'])
    const tie = [card({ at, workModel: 'onsite' }), card({ at, workModel: 'Onsite' })]
    expect(workModelOptions(tie)).toEqual(['Onsite'])
    expect(workModelOptions([...tie].reverse())).toEqual(['Onsite'])
  })

  it('is not a fixed list: any value on a ticket becomes an option, absent ones do not', () => {
    const cards = [card({ at: day(10, 1), workModel: 'Remote first' }), card({ at: day(10, 1), workModel: 'Onsite' })]
    expect(workModelOptions(cards)).toEqual(['Onsite', 'Remote first'])
    expect(workModelOptions(cards)).not.toContain('Hybrid')
    expect(workModelOptions([...cards, card({ at: day(10, 1), workModel: '4-day office' })])).toEqual(['4-day office', 'Onsite', 'Remote first'])
  })

  it('tickets without a work model (null, empty, blank) add no option', () => {
    const cards = [card({ at: day(10, 1) }), card({ at: day(10, 1), workModel: '' }), card({ at: day(10, 1), workModel: '   ' })]
    expect(workModelOptions(cards)).toEqual([])
  })

  it('includes values from every status (Low Match, Rejected, Archived)', () => {
    const cards = [
      card({ at: day(10, 1), workModel: 'Remote', statusCode: 'LOW_MATCH' }),
      card({ at: day(10, 1), workModel: 'Hybrid', statusCode: 'REJECTED' }),
      card({ at: day(10, 1), workModel: 'Onsite', statusCode: 'ARCHIVED' }),
    ]
    expect(workModelOptions(cards)).toEqual(['Hybrid', 'Onsite', 'Remote'])
  })
})

describe('work model filtering', () => {
  const remote = card({ at: day(10, 8), workModel: 'Remote' })
  const remoteLower = card({ at: day(10, 8), workModel: ' remote ' })
  const hybrid = card({ at: day(10, 8), workModel: 'Hybrid' })
  const none = card({ at: day(10, 8) })
  const all = [remote, hybrid, none, remoteLower]

  it('a selected work model keeps only matching jobs (case/whitespace-insensitive), across every status', () => {
    const lowMatch = card({ at: day(10, 8), workModel: 'Remote', statusCode: 'LOW_MATCH' })
    const rejectedHybrid = card({ at: day(10, 8), workModel: 'Hybrid', statusCode: 'REJECTED' })
    const result = filterCards([...all, lowMatch, rejectedHybrid], filters({ workModel: 'Remote' }), NOW)
    expect(ids(result)).toEqual([remote.applicationId, remoteLower.applicationId, lowMatch.applicationId])
  })

  it('jobs without a work model are hidden by a selected value but shown by All work models', () => {
    expect(ids(filterCards(all, filters({ workModel: 'Hybrid' }), NOW))).toEqual([hybrid.applicationId])
    expect(filterCards(all, filters({ workModel: null }), NOW)).toEqual(all)
  })

  it('counts as an active filter only when a value is selected', () => {
    expect(hasActiveFilters(filters({ workModel: 'Remote' }))).toBe(true)
    expect(hasActiveFilters(filters({ workModel: null }))).toBe(false)
    expect(EMPTY_FILTERS.workModel).toBeNull()
  })

  it('combines with Company, Date and Starred using AND', () => {
    const match = card({ at: day(10, 8), companyName: 'Acme', workModel: 'Remote', starred: true })
    const wrongModel = card({ at: day(10, 8), companyName: 'Acme', workModel: 'Hybrid', starred: true })
    const noModel = card({ at: day(10, 8), companyName: 'Acme', starred: true })
    const wrongCompany = card({ at: day(10, 8), companyName: 'Other', workModel: 'Remote', starred: true })
    const notStarred = card({ at: day(10, 8), companyName: 'Acme', workModel: 'Remote' })
    const tooOld = card({ at: day(8, 1), companyName: 'Acme', workModel: 'Remote', starred: true })
    const cards = [wrongModel, noModel, wrongCompany, notStarred, tooOld, match]
    const active = filters({ company: 'Acme', workModel: 'Remote', datePreset: 'LAST_30', starred: true })
    expect(ids(filterCards(cards, active, NOW))).toEqual([match.applicationId])
    expect(ids(filterCards(cards, filters({ workModel: 'Remote', starred: true }), NOW))).toEqual([
      wrongCompany.applicationId,
      tooOld.applicationId,
      match.applicationId,
    ])
  })

  it('keeps the persisted order and never mutates the cards', () => {
    const snapshot = JSON.stringify(all)
    expect(ids(filterCards(all, filters({ workModel: 'remote' }), NOW))).toEqual([remote.applicationId, remoteLower.applicationId])
    expect(JSON.stringify(all)).toBe(snapshot)
  })
})

describe('country options (derived from the tickets)', () => {
  it('lists each distinct country once (case/whitespace-insensitive), alphabetically, from every status', () => {
    const at = day(10, 1)
    const cards = [
      card({ at, country: 'Israel' }),
      card({ at, country: 'Germany', statusCode: 'LOW_MATCH' }),
      card({ at, country: ' germany ' }),
      card({ at, country: 'Germany', statusCode: 'ARCHIVED' }),
      card({ at, country: 'Netherlands', statusCode: 'REJECTED' }),
    ]
    expect(countryOptions(cards)).toEqual(['Germany', 'Israel', 'Netherlands'])
  })

  it('tickets without a country (null, empty, blank) add no option; city and work model play no part', () => {
    const at = day(10, 1)
    const cards = [card({ at, city: 'Berlin' }), card({ at, country: '' }), card({ at, country: '   ', workModel: 'Remote' })]
    expect(countryOptions(cards)).toEqual([])
  })

  it('a selection resolves to the current label of its value, or null once no ticket has it', () => {
    expect(resolveFreeTextOption(['Germany', 'Israel'], 'germany')).toBe('Germany')
    expect(resolveFreeTextOption(['Germany'], 'Israel')).toBeNull()
    expect(resolveFreeTextOption(['Germany'], null)).toBeNull()
  })
})

describe('country filtering', () => {
  const germany = card({ at: day(10, 8), country: 'Germany', city: 'Berlin' })
  const germanyLower = card({ at: day(10, 8), country: ' germany ', city: 'Munich', statusCode: 'LOW_MATCH' })
  const israel = card({ at: day(10, 8), country: 'Israel', city: 'Tel Aviv', statusCode: 'REJECTED' })
  const cityOnly = card({ at: day(10, 8), city: 'Berlin' })
  const none = card({ at: day(10, 8) })
  const all = [germany, israel, cityOnly, none, germanyLower]

  it('All countries (the default) shows every job, including jobs with an empty country', () => {
    expect(EMPTY_FILTERS.country).toBeNull()
    expect(filterCards(all, EMPTY_FILTERS, NOW)).toEqual(all)
    expect(filterCards(all, filters({ country: null }), NOW)).toEqual(all)
  })

  it('a selected country keeps only its jobs (case/whitespace-insensitive), across every status', () => {
    expect(ids(filterCards(all, filters({ country: 'Germany' }), NOW))).toEqual([germany.applicationId, germanyLower.applicationId])
    expect(ids(filterCards(all, filters({ country: 'Israel' }), NOW))).toEqual([israel.applicationId])
  })

  it('a job with only a city (empty country) is hidden by a selected country, never matched by its city', () => {
    expect(ids(filterCards(all, filters({ country: 'Berlin' }), NOW))).toEqual([])
    expect(ids(filterCards(all, filters({ country: 'Germany' }), NOW))).not.toContain(cityOnly.applicationId)
  })

  it('counts as an active filter only when a value is selected', () => {
    expect(hasActiveFilters(filters({ country: 'Germany' }))).toBe(true)
    expect(hasActiveFilters(filters({ country: null }))).toBe(false)
  })

  it('combines with Company, Work model, Date and Starred using AND', () => {
    const match = card({ at: day(10, 8), companyName: 'Acme', country: 'Germany', workModel: 'Remote', starred: true })
    const wrongCountry = card({ at: day(10, 8), companyName: 'Acme', country: 'Israel', workModel: 'Remote', starred: true })
    const noCountry = card({ at: day(10, 8), companyName: 'Acme', workModel: 'Remote', starred: true })
    const wrongCompany = card({ at: day(10, 8), companyName: 'Other', country: 'Germany', workModel: 'Remote', starred: true })
    const wrongModel = card({ at: day(10, 8), companyName: 'Acme', country: 'Germany', workModel: 'Hybrid', starred: true })
    const notStarred = card({ at: day(10, 8), companyName: 'Acme', country: 'Germany', workModel: 'Remote' })
    const tooOld = card({ at: day(8, 1), companyName: 'Acme', country: 'Germany', workModel: 'Remote', starred: true })
    const cards = [wrongCountry, noCountry, wrongCompany, wrongModel, notStarred, tooOld, match]
    const active = filters({ company: 'Acme', workModel: 'Remote', country: 'Germany', datePreset: 'LAST_30', starred: true })
    expect(ids(filterCards(cards, active, NOW))).toEqual([match.applicationId])
    expect(ids(filterCards(cards, filters({ country: 'Germany', workModel: 'Remote' }), NOW))).toEqual([
      wrongCompany.applicationId,
      notStarred.applicationId,
      tooOld.applicationId,
      match.applicationId,
    ])
  })

  it('keeps the persisted order and never mutates the cards', () => {
    const snapshot = JSON.stringify(all)
    filterCards(all, filters({ country: 'germany' }), NOW)
    expect(JSON.stringify(all)).toBe(snapshot)
  })
})

describe('interview stages filtering', () => {
  const at = day(10, 8)
  const none = card({ at })
  const one = card({ at, stageCount: 1 })
  const two = card({ at, stageCount: 2, country: 'Germany', starred: true })
  const four = card({ at, stageCount: 4, country: 'Israel', starred: true, statusCode: 'REJECTED' })
  const all = [none, four, one, two]

  it('offers each distinct positive count once, in ascending numeric order, whatever the ticket status', () => {
    expect(minStagesOptions(all)).toEqual([1, 2, 4])
    const counts = [20, 0, 4, 1, 7, 2, 4, 0, 20]
    expect(minStagesOptions(counts.map((stageCount) => card({ at, stageCount })))).toEqual([1, 2, 4, 7, 20])
    expect(minStagesOptions([none])).toEqual([])
    expect(minStagesOptions([])).toEqual([])
  })

  it('All stages (the default) shows every ticket, including those without stages', () => {
    expect(EMPTY_FILTERS.minStages).toBeNull()
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(filterCards(all, EMPTY_FILTERS, NOW)).toEqual(all)
  })

  it('a selected value is a minimum, not an exact count', () => {
    expect(hasActiveFilters(filters({ minStages: 1 }))).toBe(true)
    expect(ids(filterCards(all, filters({ minStages: 1 }), NOW))).toEqual(ids([four, one, two]))
    expect(ids(filterCards(all, filters({ minStages: 2 }), NOW))).toEqual(ids([four, two]))
    expect(ids(filterCards(all, filters({ minStages: 4 }), NOW))).toEqual(ids([four]))
  })

  it('combines with the other filters using AND', () => {
    expect(ids(filterCards(all, filters({ minStages: 2, country: 'Germany', starred: true }), NOW))).toEqual(ids([two]))
    expect(filterCards(all, filters({ minStages: 4, country: 'Germany' }), NOW)).toEqual([])
  })
})
