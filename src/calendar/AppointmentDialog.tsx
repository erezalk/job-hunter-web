import { useState } from 'react'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchApplicationStages, updateApplicationStage, type ApplicationStageRequest } from '../api/applications'
import { CALENDAR_QUERY_KEY, type CalendarEvent } from '../api/calendar'
import { StageDialog } from '../board/StageDialog'
import { UPCOMING_STAGES_QUERY_KEY } from '../upcoming/upcomingStages'

function extractError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err) && err.response?.data?.message) {
    return err.response.data.message
  }
  return fallback
}

/**
 * A calendar meeting opened as its stage: the same Edit Stage dialog the
 * Ticket Drawer uses, shown over the calendar. Saving refreshes the stage
 * everywhere it appears (Ticket Drawer, upcoming stages, calendar).
 */
export function AppointmentDialog({ event, onClose }: { event: CalendarEvent | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const applicationId = event?.applicationId
  const [error, setError] = useState<string | null>(null)

  // The same query the Ticket Drawer reads, so both stay in step.
  const stagesQuery = useQuery({
    queryKey: ['applicationStages', applicationId],
    queryFn: () => fetchApplicationStages(applicationId!),
    enabled: applicationId !== undefined,
  })
  const stage = stagesQuery.data?.find((s) => s.id === event?.stageId) ?? null

  function close() {
    setError(null)
    onClose()
  }

  const saveMutation = useMutation({
    mutationFn: (request: ApplicationStageRequest) => updateApplicationStage(event!.applicationId, event!.stageId, request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applicationStages', applicationId] })
      queryClient.invalidateQueries({ queryKey: UPCOMING_STAGES_QUERY_KEY })
      queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY })
      close()
    },
    onError: (err) => setError(extractError(err, 'Failed to save stage')),
  })

  return (
    <StageDialog
      open={!!event && !!stage}
      stage={stage}
      onClose={close}
      onSubmit={(request) => saveMutation.mutate(request)}
      submitting={saveMutation.isPending}
      error={error}
    />
  )
}
