import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as calendarApi from '../api/calendar'
import type { CalendarEvent } from '../api/calendar'
import { applicationStatus } from '../test/applicationStatuses'
import { backend, EMPTY_CALENDAR, installFakeBackend, loggedInBackend, renderApp, SETTINGS } from '../test/fakeBackend'

const NOW = new Date().toISOString()

function meeting(overrides: Partial<CalendarEvent>): CalendarEvent {
  return {
    applicationId: 12, stageId: 34, company: 'Wiz', jobTitle: 'Backend Engineer', stage: 'Technical Interview',
    date: '2026-12-09', start: '14:00', end: '15:00', interviewers: '', where: 'Zoom', outcome: '', archived: false,
    colorKey: 'c2', ...overrides,
  }
}

const WIZ = meeting({})
// Archived, and squeezed by the next meeting (compact: details only in its tooltip).
const ACME = meeting({ applicationId: 13, stageId: 35, company: 'Acme', date: '2026-12-10', start: '10:00', end: '10:30', archived: true, colorKey: null })
const NEXT = meeting({ applicationId: 14, stageId: 36, company: 'Globex', date: '2026-12-10', start: '10:30', end: '11:00', colorKey: 'c5' })

function calendarBackend(overrides: Partial<Omit<typeof EMPTY_CALENDAR, 'events'>> & { events?: CalendarEvent[] } = {}, theme = 'LIGHT') {
  loggedInBackend()
  backend.routes['GET /api/settings'] = { status: 200, data: { ...SETTINGS, theme } }
  backend.routes['GET /api/calendar'] = {
    status: 200,
    data: { ...EMPTY_CALENDAR, events: [WIZ, ACME, NEXT], idle: ['Connecteam (2)', 'Zenity Engineering (0)'], advanced: ['Catonetworks (2+1)', 'Wiz (3+2)'], advancedCancelled: ['Melio (3)'], waiting: ['Acme – Phone screen (notes)'], ...overrides },
  }
  backend.routes['GET /api/applications/12'] = {
    status: 200,
    data: { id: 12, jobId: 120, jobTitle: 'Backend Engineer', userId: 7, status: applicationStatus('INTERVIEW_PROCESS'), appliedAt: null, notes: null, starred: false, createdAt: NOW, updatedAt: NOW },
  }
  backend.routes['GET /api/jobs/120'] = {
    status: 200,
    data: {
      id: 120, companyId: 1, companyName: 'Wiz', title: 'Backend Engineer', description: null, descriptionDiscarded: false,
      country: null, city: null, workModel: null, url: null, salaryMin: null, salaryMax: null, currency: null, source: null,
      fitScore: null, discoveredAt: NOW, createdAt: NOW, updatedAt: NOW,
    },
  }
  backend.routes['GET /api/jobs/120/match'] = { status: 404 }
  backend.routes['GET /api/applications/12/stages'] = {
    status: 200,
    data: [{ id: 34, name: 'Technical Interview', scheduledAt: null, scheduledEndAt: null, interviewerNames: null, notes: null, outcome: null, createdAt: NOW, updatedAt: NOW }],
  }
  backend.routes['DELETE /api/applications/12/stages/34'] = { status: 204 }
}

async function openCalendar() {
  await userEvent.click(await screen.findByRole('button', { name: 'Calendar' }))
  const dialog = await screen.findByRole('dialog', { name: 'Interview calendar' })
  await within(dialog).findByRole('region', { name: 'This week' })
  return dialog
}

const thisWeek = () => screen.getByRole('region', { name: 'This week' })

// Right-click a meeting and pick a menu item.
async function fromMenu(element: HTMLElement, item: 'Open appointment' | 'Open position') {
  await userEvent.pointer({ keys: '[MouseRight]', target: element })
  await userEvent.click(await screen.findByRole('menuitem', { name: item }))
}
const gridEntry = (company: string) =>
  within(thisWeek()).getAllByTestId('calendar-entry').find((e) => e.textContent?.includes(company))!
const calendarGets = () => backend.calls('GET /api/calendar').length

describe('Interview calendar on the Board', () => {
  installFakeBackend()
  let scrolledTo: Element[]

  beforeEach(() => {
    scrolledTo = []
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolledTo.push(this)
    }
  })
  afterEach(() => vi.restoreAllMocks())

  it('opens from the Calendar button next to Add Job, with the browser time zone', async () => {
    calendarBackend()
    const fetchSpy = vi.spyOn(calendarApi, 'fetchCalendar')
    renderApp('/board')

    const button = await screen.findByRole('button', { name: 'Calendar' })
    expect(button.nextElementSibling).toBe(screen.getByRole('button', { name: 'Add Job' }))
    await openCalendar()

    expect(fetchSpy).toHaveBeenCalledWith(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })

  it('shows Next, This and Last week in that order, the status lines under This week, and opens on This week', async () => {
    calendarBackend()
    renderApp('/board')
    const dialog = await openCalendar()

    const regions = within(dialog).getAllByRole('region')
    expect(regions.map((r) => within(r).getByRole('heading', { level: 3 }).textContent)).toEqual(['Next week', 'This week', 'Last week'])
    expect(within(thisWeek()).getByText('Sun 6 Dec – Sat 12 Dec 2026 · 3 interviews')).toBeInTheDocument()
    expect(scrolledTo).toEqual([thisWeek()])

    const idle = within(dialog).getByText('In Interview Process with nothing scheduled: Connecteam (2), Zenity Engineering (0).')
    expect(within(dialog).queryByText(/no schedules at all/)).not.toBeInTheDocument()
    // Right below the nothing-scheduled line.
    const advanced = within(dialog).getByText('In Interview Process advanced scheduled: Catonetworks (2+1), Wiz (3+2).')
    expect(idle.nextElementSibling).toBe(advanced)
    // Below it, collapsed with no label: only the marker until it is opened.
    const cancelled = within(dialog).getByText('Advanced, then process cancelled: Melio (3).')
    const section = cancelled.closest('details')!
    expect(section).not.toHaveAttribute('open')
    expect(advanced.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(section.querySelector('summary')).toHaveTextContent('')
    expect(cancelled).not.toBeVisible()
    await userEvent.click(section.querySelector('summary')!)
    expect(cancelled).toBeVisible()
    expect(within(dialog).getByText('Waiting for a schedule: Acme – Phone screen (notes).')).toBeInTheDocument()
    // Between This week and Last week.
    expect(thisWeek().compareDocumentPosition(idle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(idle.compareDocumentPosition(regions[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(dialog).getByText('Faded entries are already past.')).toBeInTheDocument()
    // Details are collapsed by default.
    expect(within(thisWeek()).getByText('Meeting details (3)').closest('details')).not.toHaveAttribute('open')
  })

  it('shows exactly the weeks the server sends, in its order, with the status lines under This week', async () => {
    calendarBackend({
      weeks: [
        { key: 'current', title: 'This week', start: '2026-12-06' },
        { key: 'weeks-ago-3', title: '3 weeks ago', start: '2026-11-15' },
      ],
      events: [],
    })
    renderApp('/board')
    const dialog = await openCalendar()

    const regions = within(dialog).getAllByRole('region')
    expect(regions.map((r) => within(r).getByRole('heading', { level: 3 }).textContent)).toEqual(['This week', '3 weeks ago'])
    const idle = within(dialog).getByText('In Interview Process with nothing scheduled: Connecteam (2), Zenity Engineering (0).')
    expect(idle.compareDocumentPosition(regions[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(scrolledTo).toEqual([thisWeek()])
  })

  it('fetches the calendar again every time it is opened', async () => {
    calendarBackend()
    renderApp('/board')
    await openCalendar()
    expect(calendarGets()).toBe(1)

    await userEvent.click(screen.getByRole('button', { name: 'Close calendar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await openCalendar()
    await waitFor(() => expect(calendarGets()).toBe(2))
  })

  it('never shows "Archived" on grid entries or their tooltips, only on the details cards', async () => {
    calendarBackend()
    renderApp('/board')
    await openCalendar()

    const acme = gridEntry('Acme')
    expect(acme.textContent).toBe('Acme10:00')
    for (const entry of screen.getAllByTestId('calendar-entry')) {
      expect(entry.textContent).not.toMatch(/Archived/)
      expect(entry.getAttribute('aria-label') ?? '').not.toMatch(/Archived/)
    }
    await userEvent.hover(acme)
    expect((await screen.findByRole('tooltip')).textContent).toBe('Acme · 10:00–10:30 · Technical Interview')

    const acmeCard = within(thisWeek()).getAllByTestId('calendar-card').find((c) => c.textContent?.includes('Acme'))!
    expect(acmeCard).toHaveTextContent('(Archived)')
  })

  it("colors meetings by company in light mode, and in the theme's primary color without a key", async () => {
    calendarBackend()
    renderApp('/board')
    await openCalendar()

    expect(gridEntry('Wiz')).toHaveStyle({ backgroundColor: '#3a5bd9' })
    expect(gridEntry('Globex')).toHaveStyle({ backgroundColor: '#0f7c99' })
    expect(gridEntry('Acme')).toHaveStyle({ backgroundColor: '#2f4b7c' })
  })

  it('draws a meeting whose outcome says cancelled as a dashed outline, any case', async () => {
    calendarBackend({ events: [meeting({ company: 'Wiz', outcome: 'CANCELLED', colorKey: 'c2' })] })
    renderApp('/board')
    await openCalendar()

    expect(gridEntry('Wiz')).toHaveStyle({ border: '2px dashed #3a5bd9' })
    expect(gridEntry('Wiz')).not.toHaveStyle({ backgroundColor: '#3a5bd9' })
  })

  it('uses the dark palette in dark mode', async () => {
    calendarBackend({}, 'DARK')
    renderApp('/board')
    await openCalendar()

    expect(gridEntry('Wiz')).toHaveStyle({ backgroundColor: '#7d97ff' })
  })

  it('gives every meeting the primary color when company colors are off', async () => {
    calendarBackend({ companyColors: false })
    renderApp('/board')
    await openCalendar()

    expect(gridEntry('Wiz')).toHaveStyle({ backgroundColor: '#2f4b7c' })
    expect(gridEntry('Globex')).toHaveStyle({ backgroundColor: '#2f4b7c' })
  })

  it('opens the ticket above the calendar; closing it returns to the calendar', async () => {
    calendarBackend()
    renderApp('/board')
    const dialog = await openCalendar()

    await fromMenu(gridEntry('Wiz'), 'Open position')
    const close = await screen.findByRole('button', { name: 'Close ticket' })
    expect(await screen.findByRole('heading', { name: 'Backend Engineer' })).toBeInTheDocument()
    expect(backend.calls('GET /api/applications/12')).toHaveLength(1)

    // Stacked above: same z-index as the dialog and later in the document, and the dialog is inert behind it.
    const drawerRoot = close.closest('.MuiModal-root')!
    const dialogRoot = dialog.closest('.MuiModal-root')!
    expect(getComputedStyle(drawerRoot).zIndex).toBe('1300')
    expect(dialogRoot.compareDocumentPosition(drawerRoot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(dialogRoot).toHaveAttribute('aria-hidden', 'true')

    await userEvent.click(close)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Close ticket' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Interview calendar' })).toBeInTheDocument()
  })

  it('opens the ticket from a details card too', async () => {
    calendarBackend()
    renderApp('/board')
    await openCalendar()

    const card = within(thisWeek()).getAllByTestId('calendar-card').find((c) => c.textContent?.includes('Wiz'))!
    await fromMenu(card, 'Open position')
    expect(await screen.findByRole('button', { name: 'Close ticket' })).toBeInTheDocument()
  })

  it('opens the appointment itself on a click, above the calendar, and saves it', async () => {
    calendarBackend()
    backend.routes['PATCH /api/applications/12/stages/34'] = { status: 200, data: {} }
    renderApp('/board')
    await openCalendar()

    await userEvent.click(gridEntry('Wiz'))
    const stageDialog = await screen.findByRole('dialog', { name: 'Edit Stage' })
    expect(within(stageDialog).getByLabelText(/Stage name/)).toHaveValue('Technical Interview')
    expect(screen.queryByRole('button', { name: 'Close ticket' })).not.toBeInTheDocument()

    await userEvent.click(within(stageDialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(backend.calls('PATCH /api/applications/12/stages/34')).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit Stage' })).not.toBeInTheDocument())
    await waitFor(() => expect(calendarGets()).toBe(2))
    expect(await screen.findByRole('dialog', { name: 'Interview calendar' })).toBeInTheDocument()
  })

  it('offers the appointment and the ticket on a right-click, from the grid and the details', async () => {
    calendarBackend()
    renderApp('/board')
    await openCalendar()

    await userEvent.pointer({ keys: '[MouseRight]', target: gridEntry('Wiz') })
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual(['Open position', 'Open appointment'])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Open appointment' }))
    expect(await screen.findByRole('dialog', { name: 'Edit Stage' })).toBeInTheDocument()
  })

  it('refreshes after a stage is changed in the ticket', async () => {
    calendarBackend()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/board')
    await openCalendar()
    await fromMenu(gridEntry('Wiz'), 'Open position')

    await userEvent.click(await screen.findByRole('button', { name: 'Delete stage' }))
    await waitFor(() => expect(backend.calls('DELETE /api/applications/12/stages/34')).toHaveLength(1))
    await waitFor(() => expect(calendarGets()).toBe(2))
  })
})

describe('Settings → Calendar', () => {
  installFakeBackend()

  it('saves the "Color meetings by company" switch as calendarCompanyColors', async () => {
    loggedInBackend()
    backend.routes['PUT /api/settings'] = (body) => ({ status: 200, data: body })
    renderApp('/settings')

    await userEvent.click(await screen.findByRole('tab', { name: 'Calendar' }))
    const toggle = screen.getByRole('switch', { name: 'Color meetings by company' })
    expect(toggle).toBeChecked()
    expect(screen.getByText('When on, each company keeps its own color; when off, all meetings share one color.')).toBeInTheDocument()

    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(backend.calls('PUT /api/settings')).toHaveLength(1))
    expect(backend.calls('PUT /api/settings')[0].body).toMatchObject({ calendarCompanyColors: false })
    expect(await screen.findByText('Settings saved')).toBeInTheDocument()
  })

  it('asks before leaving the tab with an unsaved switch, and discards it', async () => {
    loggedInBackend()
    renderApp('/settings')

    await userEvent.click(await screen.findByRole('tab', { name: 'Calendar' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Color meetings by company' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Appearance' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Discard changes' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Appearance' })).toHaveAttribute('aria-selected', 'true'))
    await userEvent.click(await screen.findByRole('tab', { name: 'Calendar' }))
    expect(screen.getByRole('switch', { name: 'Color meetings by company' })).toBeChecked()
  })
})
