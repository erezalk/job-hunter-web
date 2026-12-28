import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchUpcomingStages } from '../api/applications'
import { selectUpcoming, stageExpiresAt, UPCOMING_STAGES_QUERY_KEY } from './upcomingStages'

// Timers stand still while the computer sleeps, so the wait is capped: after waking up,
// an expired stage is gone within a minute. (Also far below setTimeout's ~24.8 day overflow.)
const MAX_TIMER_MS = 60_000
// Land just after the instant so the stage has certainly expired when we re-check.
const TIMER_MARGIN_MS = 50

// The user's scheduled stages that are not over yet, earliest start first. The
// server returns what is not over when it answers; as time passes while the app
// stays open, a single timer for the next stage to expire re-filters the cached
// list (no refetch), and mutations refresh it through query invalidation.
export function useUpcomingStages() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: UPCOMING_STAGES_QUERY_KEY, queryFn: fetchUpcomingStages })
  const [clockMs, setClockMs] = useState(() => Date.now())

  // The clock only moves forward: it is advanced by the timer and on refresh,
  // and a fetch that completes later than it also counts as "now".
  const nowMs = Math.max(clockMs, query.dataUpdatedAt)
  const upcoming = useMemo(() => selectUpcoming(query.data, nowMs), [query.data, nowMs])
  // Not necessarily the first one: a later stage can end before a long ongoing one.
  const nextAt = upcoming.length > 0 ? Math.min(...upcoming.map(stageExpiresAt)) : null

  useEffect(() => {
    if (nextAt === null) return
    const delay = Math.min(Math.max(nextAt - Date.now(), 0) + TIMER_MARGIN_MS, MAX_TIMER_MS)
    const timer = setTimeout(() => setClockMs(Date.now()), delay)
    return () => clearTimeout(timer)
  }, [nextAt, nowMs])

  // Fresh data and a fresh "now" (e.g. when the list is opened).
  const refresh = useCallback(() => {
    setClockMs(Date.now())
    queryClient.invalidateQueries({ queryKey: UPCOMING_STAGES_QUERY_KEY })
  }, [queryClient])

  return { upcoming, isLoading: query.isLoading, isError: query.isError, refresh }
}
