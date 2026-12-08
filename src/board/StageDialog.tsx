import { useEffect, useState } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material'
import type { ApplicationStage, ApplicationStageRequest } from '../api/applications'
import { DateTimeField } from './DateTimeField'
import { autoEndParts, EMPTY_PARTS, partsFromIso, readParts, type DateTimeParts } from './dateTimeParts'
import { stageEndError } from './stageTime'

// A loaded value the user did not touch is sent back exactly as stored (seconds
// and format included); anything typed is sent as read from the parts.
function unlessUntouched(stored: string | null | undefined, parts: DateTimeParts, typed: string | null): string | null {
  if (!stored) return typed
  const loaded = partsFromIso(stored)
  const untouched = loaded.day === parts.day && loaded.month === parts.month && loaded.year === parts.year && loaded.hour === parts.hour && loaded.minute === parts.minute
  return untouched ? stored : typed
}

const EMPTY: ApplicationStageRequest = { name: '', scheduledAt: null, scheduledEndAt: null, interviewerNames: '', notes: '', outcome: '' }

export function StageDialog({
  open,
  stage,
  onClose,
  onSubmit,
  submitting,
  error,
}: {
  open: boolean
  stage: ApplicationStage | null
  onClose: () => void
  onSubmit: (request: ApplicationStageRequest) => void
  submitting: boolean
  error: string | null
}) {
  const [form, setForm] = useState<ApplicationStageRequest>(EMPTY)
  // The start and end as typed; form.scheduledAt/scheduledEndAt keep the loaded values (see unlessUntouched).
  const [start, setStart] = useState<DateTimeParts>(EMPTY_PARTS)
  const [end, setEnd] = useState<DateTimeParts>(EMPTY_PARTS)

  useEffect(() => {
    if (open) {
      setForm(
        stage
          ? {
              name: stage.name,
              scheduledAt: stage.scheduledAt,
              scheduledEndAt: stage.scheduledEndAt ?? null, // always sent: an omitted end would keep the stored one
              interviewerNames: stage.interviewerNames ?? '',
              notes: stage.notes ?? '',
              outcome: stage.outcome ?? '',
            }
          : EMPTY,
      )
      setStart(partsFromIso(stage?.scheduledAt))
      setEnd(partsFromIso(stage?.scheduledEndAt))
    }
  }, [open, stage])

  const startValue = readParts(start)
  const endValue = readParts(end)
  const startError = startValue.error
  const endError = endValue.error ?? stageEndError(startValue.iso, endValue.iso)

  // A start that has just become complete gives an empty end a default of 30 minutes later.
  function changeStart(next: DateTimeParts) {
    setStart(next)
    setEnd(autoEndParts(start, next, end))
  }

  function handleSubmit() {
    onSubmit({
      ...form,
      scheduledAt: unlessUntouched(form.scheduledAt, start, startValue.iso),
      scheduledEndAt: unlessUntouched(form.scheduledEndAt, end, endValue.iso),
    })
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{stage ? 'Edit Stage' : 'Add Stage'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          label="Stage name"
          placeholder="e.g. Technical Interview"
          required
          autoFocus
          fullWidth
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <DateTimeField label="Scheduled at" value={start} onChange={changeStart} error={startError} />
        <DateTimeField label="Ends at (optional)" value={end} onChange={setEnd} error={endError} />
        <TextField
          label="Interviewer names"
          placeholder="e.g. Alice, Bob"
          fullWidth
          value={form.interviewerNames ?? ''}
          onChange={(e) => setForm({ ...form, interviewerNames: e.target.value })}
        />
        <TextField
          label="Outcome"
          placeholder="e.g. Passed, Waiting for feedback, Cancelled (shown dashed in the calendar)"
          fullWidth
          value={form.outcome ?? ''}
          onChange={(e) => setForm({ ...form, outcome: e.target.value })}
        />
        <TextField
          label="Notes"
          multiline
          minRows={3}
          fullWidth
          value={form.notes ?? ''}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" disabled={!form.name.trim() || !!startError || !!endError || submitting} onClick={handleSubmit}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  )
}
