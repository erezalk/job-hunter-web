import { Box, Button, FormControlLabel, Paper, Switch, Typography } from '@mui/material'
import type { Settings } from '../../api/settings'
import { useUnsavedChanges } from '../../navigation/unsavedChangesContext'

interface Props {
  form: Settings
  // The settings as last saved, to know whether the switch has unsaved changes.
  saved: Settings | undefined
  onChange: (patch: Partial<Settings>) => void
  onSave: () => void
  saving: boolean
}

export function CalendarSettings({ form, saved, onChange, onSave, saving }: Props) {
  useUnsavedChanges(!!saved && form.calendarCompanyColors !== saved.calendarCompanyColors)

  return (
    <Paper elevation={0} sx={{ p: 4, border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
        Calendar
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={form.calendarCompanyColors}
            onChange={(e) => onChange({ calendarCompanyColors: e.target.checked })}
          />
        }
        label="Color meetings by company"
      />
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        When on, each company keeps its own color; when off, all meetings share one color.
      </Typography>
      <Box>
        <Button variant="contained" disabled={saving} onClick={onSave}>
          Save
        </Button>
      </Box>
    </Paper>
  )
}
