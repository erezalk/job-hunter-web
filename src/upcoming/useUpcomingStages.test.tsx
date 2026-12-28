import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as applicationsApi from '../api/applications'
import type { UpcomingStage } from '../api/applications'
import { useUpcomingStages } from './useUpcomingStages'

const MINUTE = 60_000
const START = new Date(2026, 9, 13, 12, 0).getTime()
const at = (minutes: number) => new Date(START + minutes * MINUTE).toISOString()

const stage = (stageId: number, from: number, to: number | null): UpcomingStage => ({
  stageId, stageName: `Stage ${stageId}`, scheduledAt: at(from), scheduledEndAt: to === null ? null : at(to),
  applicationId: 1, jobId: 10, jobTitle: 'Engineer', companyName: 'Acme',
})

async function renderStages(stages: UpcomingStage[]) {
  vi.spyOn(applicationsApi, 'fetchUpcomingStages').mockResolvedValue(stages)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { result } = renderHook(() => useUpcomingStages(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  await pass(0)
  return () => result.current.upcoming.map((s) => s.stageId)
}

// One act per minute at most: the hook re-arms its timer in an effect, which React runs when an act ends.
async function pass(ms: number) {
  for (let left = ms; left >= 0; left -= MINUTE) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, MINUTE)))
}

describe('useUpcomingStages as time passes', () => {
  beforeEach(() => vi.useFakeTimers({ now: START }))
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('drops each stage right after its own end (or start without an end), without refetching', async () => {
    // 1 is a long ongoing interview; 2 has no end; 3 starts later than 1 but ends before it.
    const ids = await renderStages([stage(1, -10, 180), stage(2, 5, null), stage(3, 20, 50)])
    expect(ids()).toEqual([1, 2, 3])

    await pass(5 * MINUTE - 1000)
    expect(ids()).toEqual([1, 2, 3])
    await pass(1100)
    expect(ids()).toEqual([1, 3])

    await pass(44 * MINUTE)
    expect(ids()).toEqual([1, 3]) // 3 has started and is still running
    await pass(MINUTE)
    expect(ids()).toEqual([1])

    await pass(131 * MINUTE)
    expect(ids()).toEqual([])
    expect(applicationsApi.fetchUpcomingStages).toHaveBeenCalledTimes(1)
  })

  it('catches up within a minute after the computer slept past the end', async () => {
    const ids = await renderStages([stage(1, -10, 60)])
    // Asleep: the clock moves on while timers stand still.
    vi.setSystemTime(START + 120 * MINUTE)
    await pass(MINUTE + 100)
    expect(ids()).toEqual([])
  })
})
