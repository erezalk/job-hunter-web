import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ApplicationStatus } from '../../api/applications'
import { APPLICATION_STATUSES } from '../../test/applicationStatuses'
import { backend, installFakeBackend, loggedInBackend, renderApp, SETTINGS, type Reply } from '../../test/fakeBackend'
import { columnLabelsPayload, columnNameErrors } from './columnNames'

const PUT_LABELS = 'PUT /api/application-statuses/labels'

/** Stateful stand-in for the statuses endpoints: stores the custom names exactly as the server would. */
function statusesBackend(initialLabels: Record<string, string> = {}, putReply?: Reply) {
  loggedInBackend()
  backend.routes['GET /api/settings'] = { status: 200, data: { ...SETTINGS, visibleBoardStatuses: ['NEW', 'CV_SENT'] } }
  let custom = { ...initialLabels }
  const statuses = (): ApplicationStatus[] =>
    // Deliberately out of order: the UI sorts by sortOrder.
    [...APPLICATION_STATUSES].reverse().map((s) => ({ ...s, label: custom[s.code] || s.defaultLabel }))
  backend.routes['GET /api/application-statuses'] = () => ({ status: 200, data: statuses() })
  backend.routes[PUT_LABELS] = (body): Reply => {
    if (putReply) return putReply
    const labels = (body as { labels: Record<string, string> }).labels
    custom = Object.fromEntries(
      Object.entries(labels).filter(([code, name]) => name.trim() && name !== APPLICATION_STATUSES.find((s) => s.code === code)!.defaultLabel),
    )
    return { status: 200, data: statuses() }
  }
}

async function openBoardTab() {
  await userEvent.click(await screen.findByRole('tab', { name: 'Board' }))
  return screen.findByRole('region', { name: 'Column names' })
}

const nameField = (defaultLabel: string) => screen.getByRole('textbox', { name: `${defaultLabel} column name` })
const section = () => screen.getByRole('region', { name: 'Column names' })
const saveButton = () => within(section()).getByRole('button', { name: 'Save' })
const putBodies = () => backend.calls(PUT_LABELS).map((r) => (r.body as { labels: Record<string, string> }).labels)

const DEFAULT_PAYLOAD = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s.code, '']))

describe('Column names in Settings → Board', () => {
  installFakeBackend()

  it('shows one field per column in board order, prefilled with the current name and showing the default', async () => {
    statusesBackend({ CV_SENT: 'Applied' })
    renderApp('/settings')
    const names = await openBoardTab()

    const fields = within(names).getAllByRole('textbox')
    expect(fields.map((f) => f.getAttribute('aria-label'))).toEqual(APPLICATION_STATUSES.map((s) => `${s.defaultLabel} column name`))
    expect(nameField('CV Sent')).toHaveValue('Applied')
    expect(nameField('New')).toHaveValue('New')
    expect(within(names).getByText('Default: CV Sent')).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it('saves a rename with the full set of names, and the Board shows the new name right away', async () => {
    statusesBackend()
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('New'), { target: { value: '  Inbox ' } })
    await userEvent.click(saveButton())

    expect(await within(section()).findByText('Column names saved.')).toBeInTheDocument()
    expect(putBodies()).toEqual([{ ...DEFAULT_PAYLOAD, NEW: 'Inbox' }])
    expect(nameField('New')).toHaveValue('Inbox')
    // The visible-columns list on the same tab uses the new name too.
    expect(screen.getByRole('checkbox', { name: 'Inbox' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Board' }))
    expect(await screen.findByText('Inbox')).toBeInTheDocument()
    expect(screen.getByText('CV Sent')).toBeInTheDocument()
    expect(screen.queryByText('New')).not.toBeInTheDocument()
  })

  it('uses custom names in the AI Matching fit-score explanation', async () => {
    statusesBackend({ NEW: 'Inbox', LOW_MATCH: 'Not for me' })
    // The explanation is shown once a provider is picked.
    backend.routes['GET /api/settings'] = { status: 200, data: { ...SETTINGS, aiProvider: 'ANTHROPIC', aiModel: 'claude-x' } }
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('tab', { name: 'AI Matching' }))

    expect(await screen.findByText(/a job in Inbox scoring below this moves to Not for me/)).toBeInTheDocument()
  })

  it('resets a custom name to the default, sending it blank so the server removes it', async () => {
    statusesBackend({ CV_SENT: 'Applied', OFFER: 'Offers' })
    renderApp('/settings')
    await openBoardTab()

    expect(screen.getByRole('button', { name: 'Reset New to default' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Reset CV Sent to default' }))
    expect(nameField('CV Sent')).toHaveValue('CV Sent')
    await userEvent.click(saveButton())

    await within(section()).findByText('Column names saved.')
    expect(putBodies()).toEqual([{ ...DEFAULT_PAYLOAD, OFFER: 'Offers' }])
    expect(nameField('CV Sent')).toHaveValue('CV Sent')
    expect(nameField('Offer')).toHaveValue('Offers')
  })

  it('treats a cleared field as the default name', async () => {
    statusesBackend({ CV_SENT: 'Applied' })
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('CV Sent'), { target: { value: '   ' } })
    await userEvent.click(saveButton())

    await within(section()).findByText('Column names saved.')
    expect(putBodies()).toEqual([DEFAULT_PAYLOAD])
    expect(nameField('CV Sent')).toHaveValue('CV Sent')
  })

  it('blocks saving two columns with the same name (ignoring case) and says why', async () => {
    statusesBackend()
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('Offer'), { target: { value: 'new' } })

    expect(within(section()).getAllByText('Another column is already named “new”.')).toHaveLength(1)
    expect(within(section()).getByText('Another column is already named “New”.')).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()

    fireEvent.change(nameField('Offer'), { target: { value: 'Offer!' } })
    expect(within(section()).queryByText(/Another column is already named/)).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
    expect(putBodies()).toEqual([])
  })

  it('blocks names over 100 characters', async () => {
    statusesBackend()
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('New'), { target: { value: 'x'.repeat(101) } })
    expect(within(section()).getByText('Use at most 100 characters.')).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()

    fireEvent.change(nameField('New'), { target: { value: 'x'.repeat(100) } })
    expect(saveButton()).toBeEnabled()
  })

  it("shows the server's validation message and keeps the typed names", async () => {
    statusesBackend({}, { status: 400, data: { message: 'Two columns cannot share the name "Inbox"' } })
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('New'), { target: { value: 'Inbox' } })
    await userEvent.click(saveButton())

    expect(await within(section()).findByText('Two columns cannot share the name "Inbox"')).toBeInTheDocument()
    expect(nameField('New')).toHaveValue('Inbox')
    expect(saveButton()).toBeEnabled()
  })

  it("puts a server error for one column next to that column's field", async () => {
    statusesBackend({}, { status: 400, data: { message: 'Validation failed', fieldErrors: [{ field: 'labels.OFFER', message: 'Name is too long' }] } })
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('Offer'), { target: { value: 'Offer received' } })
    await userEvent.click(saveButton())

    expect(await within(section()).findByText('Name is too long')).toBeInTheDocument()
    expect(nameField('Offer')).toHaveAttribute('aria-invalid', 'true')
  })

  it('asks before leaving the Board tab with unsaved names, and discards them on confirm', async () => {
    statusesBackend()
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('New'), { target: { value: 'Inbox' } })
    await userEvent.click(screen.getByRole('tab', { name: 'Appearance' }))
    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Column names' })).not.toBeInTheDocument())
    await openBoardTab()
    expect(nameField('New')).toHaveValue('New')
    expect(putBodies()).toEqual([])
  })

  it('discards typed names with Discard changes', async () => {
    statusesBackend({ OFFER: 'Offers' })
    renderApp('/settings')
    await openBoardTab()

    fireEvent.change(nameField('Offer'), { target: { value: 'Something else' } })
    await userEvent.click(within(section()).getByRole('button', { name: 'Discard changes' }))

    expect(nameField('Offer')).toHaveValue('Offers')
    expect(saveButton()).toBeDisabled()
  })
})

describe('column name rules', () => {
  const statuses = APPLICATION_STATUSES.slice(0, 3)

  it('accepts unique names and blanks (a blank shows the default)', () => {
    expect(columnNameErrors(statuses, { NEW: '', CV_SENT: 'Applied', INTERVIEW_PROCESS: 'Interviewing' })).toEqual({})
  })

  it('flags every column of a duplicate name, including a blank that falls back to the default', () => {
    expect(Object.keys(columnNameErrors(statuses, { NEW: '', CV_SENT: ' NEW ', INTERVIEW_PROCESS: 'x' }))).toEqual(['NEW', 'CV_SENT'])
  })

  it('sends custom names trimmed and default or blank names as blank', () => {
    expect(columnLabelsPayload(statuses, { NEW: 'New', CV_SENT: ' Applied ', INTERVIEW_PROCESS: '' })).toEqual({
      NEW: '', CV_SENT: 'Applied', INTERVIEW_PROCESS: '',
    })
  })
})
