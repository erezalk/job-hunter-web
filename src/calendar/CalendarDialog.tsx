import { Fragment, useEffect, useId, useRef, type KeyboardEvent, type Ref } from 'react'
import {
  Alert,
  Box,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { alpha, useTheme, type Theme } from '@mui/material/styles'
import CloseIcon from '@mui/icons-material/Close'
import { useQuery } from '@tanstack/react-query'
import { browserTimeZone, CALENDAR_QUERY_KEY, fetchCalendar, type Calendar, type CalendarEvent, type CalendarWeek } from '../api/calendar'
import { useTicketDrawer } from '../board/TicketDrawerContext'
import { meetingColor } from './calendarColors'
import {
  DAY_NAMES,
  END_HOUR,
  formatDay,
  HOUR_HEIGHT,
  isCancelled,
  layoutWeek,
  START_HOUR,
  timeRange,
  weekRangeLabel,
  type PlacedEvent,
} from './calendarLayout'

const WEEK_ORDER: CalendarWeek['key'][] = ['next', 'current', 'previous']
const ROWS = END_HOUR - START_HOUR

interface Props {
  open: boolean
  onClose: () => void
}

/**
 * The interview calendar (Next week, This week, Last week) in a modal over the
 * Board. Clicking a meeting opens its ticket in the Ticket Drawer above this
 * dialog; closing the drawer returns here.
 */
export function CalendarDialog({ open, onClose }: Props) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" fullScreen={fullScreen} scroll="paper">
      <DialogTitle sx={{ pr: 7 }}>Interview calendar</DialogTitle>
      <IconButton onClick={onClose} aria-label="Close calendar" sx={{ position: 'absolute', right: 12, top: 12 }}>
        <CloseIcon />
      </IconButton>
      <DialogContent>
        {/* Mounted only while the dialog is open, so every opening refetches. */}
        <CalendarContent />
      </DialogContent>
    </Dialog>
  )
}

function CalendarContent() {
  const timezone = browserTimeZone()
  const query = useQuery({
    queryKey: [...CALENDAR_QUERY_KEY, timezone],
    queryFn: () => fetchCalendar(timezone),
    refetchOnMount: 'always',
  })
  const { openTicket } = useTicketDrawer()

  // Open on This week; Next week is just above it.
  const currentWeek = useRef<HTMLElement>(null)
  const scrolled = useRef(false)
  const calendar = query.data
  useEffect(() => {
    if (!calendar || scrolled.current || !currentWeek.current) return
    scrolled.current = true
    currentWeek.current.scrollIntoView?.({ block: 'start' })
  }, [calendar])

  if (query.isLoading) return <Typography color="text.secondary">Loading calendar…</Typography>
  if (!calendar) return <Alert severity="error">Failed to load the calendar.</Alert>

  const weeks = WEEK_ORDER.map((key) => calendar.weeks.find((w) => w.key === key)).filter((w) => w !== undefined)
  const openMeeting = (event: CalendarEvent) => openTicket(event.applicationId, { overDialog: true })

  return (
    <>
      {weeks.map((week) => (
        <Fragment key={week.key}>
          <WeekSection
            week={week}
            calendar={calendar}
            onOpen={openMeeting}
            sectionRef={week.key === 'current' ? currentWeek : undefined}
          />
          {week.key === 'current' && <StatusNote calendar={calendar} />}
        </Fragment>
      ))}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 3.5, fontSize: 13 }}>
        Faded entries are already past.
      </Typography>
    </>
  )
}

// Right under This week: Interview Process companies with nothing ahead, and stages waiting for a date.
function StatusNote({ calendar }: { calendar: Calendar }) {
  const lines = [
    calendar.idle.length > 0 && `In Interview Process with nothing scheduled: ${calendar.idle.join(', ')}.`,
    calendar.never.length > 0 && `In Interview Process with no schedules at all, past or future: ${calendar.never.join(', ')}.`,
    calendar.waiting.length > 0 && `Waiting for a schedule: ${calendar.waiting.join('; ')}.`,
  ].filter((line) => line !== false)
  if (lines.length === 0) return null
  return (
    <Box sx={{ mt: 3.5 }}>
      {lines.map((line) => (
        <Typography key={line} variant="body2" color="text.secondary" sx={{ fontSize: 13 }}>
          {line}
        </Typography>
      ))}
    </Box>
  )
}

function useMeetingColor(calendar: Calendar) {
  const theme = useTheme()
  return (event: CalendarEvent) =>
    meetingColor(event.colorKey, calendar.companyColors, theme.palette.mode, theme.palette.primary.main)
}

const todayBackground = (theme: Theme) => alpha(theme.palette.warning.main, theme.palette.mode === 'light' ? 0.14 : 0.12)

// Enter/Space activate a meeting like a click.
function activateOnKey(open: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      open()
    }
  }
}

function WeekSection({
  week,
  calendar,
  onOpen,
  sectionRef,
}: {
  week: CalendarWeek
  calendar: Calendar
  onOpen: (event: CalendarEvent) => void
  sectionRef?: Ref<HTMLElement>
}) {
  const headingId = useId()
  const layout = layoutWeek(week.start, calendar.events)
  const colorOf = useMeetingColor(calendar)
  const isPast = (event: CalendarEvent) => event.date < calendar.today

  return (
    <Box
      component="section"
      ref={sectionRef}
      aria-labelledby={headingId}
      sx={{ '&:not(:first-of-type)': { mt: 4.5 } }}
    >
      <Typography id={headingId} variant="h6" component="h3" sx={{ fontWeight: 700 }}>
        {week.title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {weekRangeLabel(week.start, layout.events.length)}
      </Typography>

      <Paper
        variant="outlined"
        data-testid="calendar-grid"
        sx={{
          display: 'grid',
          gridTemplateColumns: '48px repeat(7, 1fr)',
          overflow: 'hidden',
          // Like the old page: no grid on narrow screens, the details below still list every meeting.
          '@media (max-width: 760px)': { display: 'none' },
        }}
      >
        <Box sx={headSx} />
        {layout.dates.map((date, i) => (
          <Box key={date} sx={[headSx, date === calendar.today && { bgcolor: todayBackground }]}>
            {DAY_NAMES[i]}
            <Typography component="small" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {formatDay(date)}
              {date === calendar.today && ' · today'}
            </Typography>
          </Box>
        ))}

        <Box sx={{ position: 'relative', height: ROWS * HOUR_HEIGHT }}>
          {Array.from({ length: ROWS - 1 }, (_, i) => START_HOUR + 1 + i).map((hour) => (
            <Typography
              key={hour}
              variant="caption"
              color="text.secondary"
              sx={{ position: 'absolute', right: 6, top: (hour - START_HOUR) * HOUR_HEIGHT, transform: 'translateY(-50%)', fontSize: 11 }}
            >
              {String(hour).padStart(2, '0')}:00
            </Typography>
          ))}
        </Box>

        {layout.dates.map((date, i) => (
          <Box
            key={date}
            sx={[
              { position: 'relative', height: ROWS * HOUR_HEIGHT, borderLeft: 1, borderColor: 'divider' },
              i >= 5 && { bgcolor: 'action.hover' },
              date === calendar.today && { bgcolor: todayBackground },
            ]}
          >
            {Array.from({ length: ROWS - 1 }, (_, h) => (
              <Box
                key={h}
                sx={{ position: 'absolute', left: 0, right: 0, top: (h + 1) * HOUR_HEIGHT, borderTop: 1, borderColor: 'divider' }}
              />
            ))}
            {layout.days[i].map((placed) => (
              <GridEntry
                key={placed.event.stageId}
                placed={placed}
                color={colorOf(placed.event)}
                past={isPast(placed.event)}
                cancelled={isCancelled(placed.event)}
                onOpen={() => onOpen(placed.event)}
              />
            ))}
          </Box>
        ))}
      </Paper>

      {layout.events.length > 0 && (
        <Box
          component="details"
          sx={{
            mt: 1.75,
            typography: 'body2',
            '& > summary': {
              cursor: 'pointer',
              color: 'text.secondary',
              fontWeight: 600,
              py: 0.5,
              '&:hover, &:focus-visible': { color: 'text.primary' },
            },
          }}
        >
          <summary>Meeting details ({layout.events.length})</summary>
          <Box sx={{ mt: 1.75, display: 'grid', gap: 1.25 }}>
            {layout.events.map((event) => (
              <DetailsCard
                key={event.stageId}
                event={event}
                dayName={DAY_NAMES[layout.dates.indexOf(event.date)]}
                clashes={layout.clashesOf(event)}
                color={colorOf(event)}
                past={isPast(event)}
                onOpen={() => onOpen(event)}
              />
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

const headSx = {
  p: '10px 6px',
  textAlign: 'center',
  borderBottom: 1,
  borderColor: 'divider',
  fontWeight: 600,
  typography: 'body2',
} as const

// One meeting on the grid. Never says "Archived" (also not in its tooltip).
function GridEntry({
  placed,
  color,
  past,
  cancelled,
  onOpen,
}: {
  placed: PlacedEvent
  color: string
  past: boolean
  cancelled: boolean
  onOpen: () => void
}) {
  const { event, compact, clashes } = placed
  const narrow = placed.cols > 1
  const width = 100 / placed.cols
  const tooltip = [
    compact ? `${event.company} · ${timeRange(event)} · ${event.stage}` : '',
    clashes.length > 0 ? `Overlaps with ${clashes.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <Tooltip title={tooltip} describeChild slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line' } } }}>
      <Box
        role="button"
        tabIndex={0}
        data-testid="calendar-entry"
        onClick={onOpen}
        onKeyDown={activateOnKey(onOpen)}
        sx={[
          {
            position: 'absolute',
            top: placed.top,
            height: placed.height,
            left: `calc(${placed.col * width}% + 4px)`,
            width: `calc(${width}% - 8px)`,
            borderRadius: 1,
            p: '6px 8px',
            overflow: 'hidden',
            color: '#fff',
            bgcolor: color,
            fontSize: 12,
            lineHeight: 1.3,
            boxShadow: '0 1px 2px rgba(0,0,0,.15)',
            cursor: 'pointer',
            '& b': { display: 'block', fontSize: 13 },
            '& span': { display: 'block', opacity: 0.92 },
            '&:focus-visible': { outline: 2, outlineColor: 'text.primary', outlineOffset: 1 },
          },
          past && { opacity: 0.66 },
          narrow && { fontSize: 11, p: '4px 5px', overflowWrap: 'anywhere', '& b': { fontSize: 11.5 } },
          // Squeezed by the next appointment: one line, the company shortened, start time only.
          compact && {
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            p: '2px 8px',
            whiteSpace: 'nowrap',
            '& b': { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12 },
            '& span': { flex: 'none' },
          },
          clashes.length > 0 && { outline: (theme) => `2px solid ${theme.palette.error.main}`, outlineOffset: 1 },
          // Cancelled: only a dashed outline in the company color, no fill.
          cancelled && { bgcolor: 'transparent', color, border: `2px dashed ${color}`, boxShadow: 'none' },
        ]}
      >
        {compact ? (
          <>
            <b>{event.company}</b>
            <span>{event.start}</span>
          </>
        ) : (
          <>
            <b>{event.company}</b>
            <span>
              {timeRange(event)} · {event.stage}
            </span>
            {event.where && <span>{event.where}</span>}
          </>
        )}
      </Box>
    </Tooltip>
  )
}

function DetailsCard({
  event,
  dayName,
  clashes,
  color,
  past,
  onOpen,
}: {
  event: CalendarEvent
  dayName: string
  clashes: string[]
  color: string
  past: boolean
  onOpen: () => void
}) {
  return (
    <Paper
      variant="outlined"
      role="button"
      tabIndex={0}
      data-testid="calendar-card"
      onClick={onOpen}
      onKeyDown={activateOnKey(onOpen)}
      sx={[
        { p: '12px 14px', borderLeft: `5px solid ${color}`, cursor: 'pointer' },
        past && { opacity: 0.74 },
      ]}
    >
      <Typography component="h4" sx={{ fontWeight: 600, fontSize: 15, mb: 0.5 }}>
        {dayName} {formatDay(event.date)} · {timeRange(event)} — {event.company}
        {event.archived && <small> (Archived)</small>}
        {clashes.length > 0 && <Chip size="small" color="error" label="Conflict" sx={{ ml: 0.75 }} />}
      </Typography>
      {clashes.length > 0 && (
        <Typography variant="body2" color="error" sx={{ fontWeight: 600 }}>
          ⚠ Overlaps with {clashes.join(', ')}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary">
        {event.stage} · {event.jobTitle}
        {event.outcome && (
          <>
            {' · '}
            <b>{event.outcome}</b>
          </>
        )}
      </Typography>
      {event.interviewers && (
        <Typography variant="body2" color="text.secondary">
          With: {event.interviewers}
        </Typography>
      )}
      {event.where && (
        <Typography variant="body2" color="text.secondary">
          Where: {event.where}
        </Typography>
      )}
    </Paper>
  )
}
