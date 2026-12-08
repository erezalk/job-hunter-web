import { useId, useState } from 'react'
import { Alert, Box, Button, IconButton, InputAdornment, Paper, TextField, Tooltip, Typography } from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { updateApplicationStatusLabels, type ApplicationStatus } from '../../api/applications'
import { formErrors } from '../../api/formErrors'
import { APPLICATION_STATUSES_QUERY_KEY, useApplicationStatuses } from '../../board/boardColumns'
import { useUnsavedChanges } from '../../navigation/unsavedChangesContext'
import { columnLabelsPayload, columnNameErrors } from './columnNames'

type Feedback = { severity: 'success' | 'error'; message: string }

function savedNames(statuses: ApplicationStatus[]): Record<string, string> {
  return Object.fromEntries(statuses.map((s) => [s.code, s.label]))
}

// The server names a field after the request map entry (e.g. "labels.CV_SENT");
// errors that point at one column go next to it, anything else above the form.
function serverErrors(err: unknown, statuses: ApplicationStatus[]): { fields: Record<string, string>; message: string | null } {
  const result = formErrors(err, 'Could not save the column names. Try again.')
  const fields: Record<string, string> = {}
  const other: string[] = []
  for (const [field, message] of Object.entries(result.fields)) {
    const status = statuses.find((s) => field === s.code || field.endsWith(`.${s.code}`) || field.endsWith(`[${s.code}]`))
    if (status) fields[status.code] = message
    else other.push(message)
  }
  return { fields, message: result.message ?? (other.length > 0 ? other.join(' ') : null) }
}

/**
 * Settings → Board → Column names: the user's own name for each Board column.
 * Saving replaces all custom names at once and puts the server's answer in the
 * statuses query, so the Board, the Ticket Drawer and every other place that
 * shows a column name switch to the new names immediately.
 */
export function ColumnNamesSettings() {
  const queryClient = useQueryClient()
  const statusesQuery = useApplicationStatuses()
  // null until the statuses have loaded; afterwards the typed names per status code.
  const [draft, setDraft] = useState<Record<string, string> | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const statuses = statusesQuery.data
  if (statuses && draft === null) {
    setDraft(savedNames(statuses))
  }
  const names = draft ?? {}
  const dirty = !!statuses && draft !== null && statuses.some((s) => (draft[s.code] ?? '') !== s.label)
  useUnsavedChanges(dirty)
  const clientErrors = statuses ? columnNameErrors(statuses, names) : {}
  const hasClientErrors = Object.keys(clientErrors).length > 0

  const saveMutation = useMutation({
    mutationFn: (labels: Record<string, string>) => updateApplicationStatusLabels(labels),
    onMutate: () => {
      setFeedback(null)
      setServerFieldErrors({})
    },
    onSuccess: (result) => {
      queryClient.setQueryData(APPLICATION_STATUSES_QUERY_KEY, result)
      setDraft(savedNames(result))
      setFeedback({ severity: 'success', message: 'Column names saved.' })
    },
    onError: (err) => {
      const errors = serverErrors(err, statuses ?? [])
      setServerFieldErrors(errors.fields)
      if (errors.message) setFeedback({ severity: 'error', message: errors.message })
    },
  })

  function setName(code: string, value: string) {
    setDraft((current) => ({ ...current, [code]: value }))
    setServerFieldErrors(({ [code]: _removed, ...rest }) => rest)
    if (feedback?.severity === 'success') setFeedback(null)
  }

  const headingId = useId()
  const busy = saveMutation.isPending

  return (
    <Paper
      component="section"
      aria-labelledby={headingId}
      elevation={0}
      sx={{ p: 4, mt: 3, border: '1px solid', borderColor: 'divider' }}
    >
      <Typography id={headingId} variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
        Column names
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Rename the Board columns. The new names show everywhere a column or status appears; a blank name uses the
        default one.
      </Typography>

      {statusesQuery.isLoading && <Typography color="text.secondary">Loading…</Typography>}
      {statusesQuery.isError && <Alert severity="error">Could not load the Board columns.</Alert>}

      {statuses && draft !== null && (
        <>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {statuses.map((status) => {
              const value = names[status.code] ?? ''
              const error = clientErrors[status.code] ?? serverFieldErrors[status.code]
              const isDefault = (value.trim() || status.defaultLabel) === status.defaultLabel
              return (
                <TextField
                  key={status.code}
                  label={status.defaultLabel}
                  value={value}
                  placeholder={status.defaultLabel}
                  onChange={(e) => setName(status.code, e.target.value)}
                  disabled={busy}
                  error={!!error}
                  helperText={error ?? `Default: ${status.defaultLabel}`}
                  fullWidth
                  size="small"
                  slotProps={{
                    // No maxLength: a longer paste is shown with the limit message instead of being cut silently.
                    htmlInput: { 'aria-label': `${status.defaultLabel} column name` },
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title="Reset to default">
                            <span>
                              <IconButton
                                size="small"
                                edge="end"
                                aria-label={`Reset ${status.defaultLabel} to default`}
                                disabled={busy || isDefault}
                                onClick={() => setName(status.code, status.defaultLabel)}
                              >
                                <RestartAltIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              )
            })}
          </Box>

          {feedback && (
            <Alert severity={feedback.severity} sx={{ mt: 2 }} onClose={() => setFeedback(null)}>
              {feedback.message}
            </Alert>
          )}

          <Box sx={{ display: 'flex', gap: 1.5, mt: 2 }}>
            <Button
              variant="contained"
              disabled={!dirty || hasClientErrors || busy}
              onClick={() => saveMutation.mutate(columnLabelsPayload(statuses, names))}
            >
              {busy ? 'Saving…' : 'Save'}
            </Button>
            <Button
              onClick={() => {
                setDraft(savedNames(statuses))
                setServerFieldErrors({})
                setFeedback(null)
              }}
              disabled={!dirty || busy}
            >
              Discard changes
            </Button>
          </Box>
        </>
      )}
    </Paper>
  )
}
