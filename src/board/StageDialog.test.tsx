import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationStage } from '../api/applications'
import { dateTimeGroup, dateTimePart, dateTimeValue, setDateTime } from '../test/dateTimeField'
import { StageDialog } from './StageDialog'

// Built from local calendar fields (what the Day/Month/Year/Time inputs show), so it passes in any timezone.
const local = (h: number, min = 0) => new Date(2026, 9, 29, h, min).toISOString()
const NOW = new Date().toISOString()

const STAGE: ApplicationStage = {
  id: 5, name: 'Phone screen', scheduledAt: local(13), scheduledEndAt: local(14), interviewerNames: 'Dana', notes: 'Asked about Spring',
  outcome: 'Passed', createdAt: NOW, updatedAt: NOW,
}
const WITHOUT_END: ApplicationStage = { ...STAGE, scheduledEndAt: null }

function renderDialog(stage: ApplicationStage | null) {
  const onSubmit = vi.fn()
  render(<StageDialog open stage={stage} onClose={vi.fn()} onSubmit={onSubmit} submitting={false} error={null} />)
  return onSubmit
}

const START = 'Scheduled at'
const END = 'Ends at (optional)'
const save = () => screen.getByRole('button', { name: 'Save' })

describe('Add Stage', () => {
  it('saves with only a start time and sends no end time once the suggested end is cleared', async () => {
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Recruiter call')
    setDateTime(START, '2026-10-29T13:00')

    expect(dateTimeValue(END)).toBe('2026-10-29T13:30')
    setDateTime(END, '')
    expect(dateTimeValue(END)).toBe('')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Recruiter call', scheduledAt: local(13), scheduledEndAt: null }))
  })

  it('saves with no times at all, as before', async () => {
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Take-home')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: null, scheduledEndAt: null }))
  })

  it('accepts an end time after the start', async () => {
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Tech interview')
    setDateTime(START, '2026-10-29T13:00')
    setDateTime(END, '2026-10-29T14:00')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: local(13), scheduledEndAt: local(14) }))
  })

  it('cannot be saved with an end equal to or before the start, and says why', async () => {
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Tech interview')
    setDateTime(START, '2026-10-29T13:00')

    setDateTime(END, '2026-10-29T13:00')
    expect(screen.getByText('End must be after the start')).toBeInTheDocument()
    expect(save()).toBeDisabled()
    setDateTime(END, '2026-10-29T12:00')
    expect(save()).toBeDisabled()

    setDateTime(END, '2026-10-29T15:00')
    expect(screen.queryByText('End must be after the start')).not.toBeInTheDocument()
    expect(save()).toBeEnabled()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('cannot be saved with an end but no start', async () => {
    renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Tech interview')
    setDateTime(END, '2026-10-29T14:00')

    expect(screen.getByText('Set a start time before an end time')).toBeInTheDocument()
    expect(save()).toBeDisabled()
  })
})

describe('Edit Stage', () => {
  it('loads the existing end time and the rest of the stage', () => {
    renderDialog(STAGE)

    expect(dateTimeValue(START)).toBe('2026-10-29T13:00')
    expect(dateTimeValue(END)).toBe('2026-10-29T14:00')
    expect(screen.getByLabelText(/Stage name/)).toHaveValue('Phone screen')
    expect(screen.getByLabelText('Interviewer names')).toHaveValue('Dana')
    expect(screen.getByLabelText('Outcome')).toHaveValue('Passed')
    expect(screen.getByLabelText('Notes')).toHaveValue('Asked about Spring')
  })

  it('leaves the end empty for a stage that has none and saves it unchanged', async () => {
    const onSubmit = renderDialog(WITHOUT_END)
    expect(dateTimeValue(END)).toBe('')

    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Phone screen', scheduledAt: local(13), scheduledEndAt: null, interviewerNames: 'Dana', notes: 'Asked about Spring', outcome: 'Passed',
    })
  })

  it('can add an end time to a stage that has none', async () => {
    const onSubmit = renderDialog(WITHOUT_END)
    setDateTime(END, '2026-10-29T13:45')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledEndAt: local(13, 45) }))
  })

  it('can change the end time', async () => {
    const onSubmit = renderDialog(STAGE)
    setDateTime(END, '2026-10-29T15:30')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: local(13), scheduledEndAt: local(15, 30) }))
  })

  it('always sends scheduledEndAt, even when the loaded stage has no such property, so the server never has to guess', async () => {
    const legacy = { ...WITHOUT_END } as Partial<ApplicationStage>
    delete legacy.scheduledEndAt
    const onSubmit = renderDialog(legacy as ApplicationStage)
    await userEvent.click(save())

    expect(onSubmit.mock.calls[0][0]).toHaveProperty('scheduledEndAt', null)
  })

  it('can remove the end time, sending null so the stage has no end again', async () => {
    const onSubmit = renderDialog(STAGE)
    setDateTime(END, '')
    expect(save()).toBeEnabled()
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Phone screen', scheduledAt: local(13), scheduledEndAt: null, interviewerNames: 'Dana', notes: 'Asked about Spring', outcome: 'Passed',
    })
  })

  it('keeps a valid end when only the start moves earlier', async () => {
    const onSubmit = renderDialog(STAGE)
    setDateTime(START, '2026-10-29T13:30')
    await userEvent.click(save())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: local(13, 30), scheduledEndAt: local(14) }))
  })

  it('does not silently drop or change the end when the start moves to or past it: saving is blocked until one is fixed', async () => {
    renderDialog(STAGE)
    setDateTime(START, '2026-10-29T14:00')

    expect(dateTimeValue(END)).toBe('2026-10-29T14:00')
    expect(screen.getByText('End must be after the start')).toBeInTheDocument()
    expect(save()).toBeDisabled()

    setDateTime(START, '2026-10-29T16:00')
    expect(dateTimeValue(END)).toBe('2026-10-29T14:00')
    expect(save()).toBeDisabled()

    // Fixing the end (or moving the start back) re-enables saving.
    setDateTime(END, '2026-10-29T17:00')
    expect(save()).toBeEnabled()
  })
})

describe('typing a date and time', () => {
  // "Today" is Friday 4 Dec 2026, 09:00 local time.
  const useToday = () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 9, 0))
  }
  afterEach(() => vi.useRealTimers())

  it('groups Day, Month, Year, Hour and Minute, in that order, under each field label, all empty', () => {
    renderDialog(null)
    for (const label of [START, END]) {
      const parts = within(dateTimeGroup(label)).getAllByRole('textbox')
      expect(parts.map((p) => p.getAttribute('aria-label'))).toEqual(['Day', 'Month', 'Year', 'Hour', 'Minute'])
      expect(parts.map((p) => (p as HTMLInputElement).value)).toEqual(['', '', '', '', ''])
    }
  })

  it('moves from a full day to Month, and from a full month straight to Time, filling in the year', async () => {
    useToday()
    renderDialog(null)

    await userEvent.click(dateTimePart(START, 'Day'))
    await userEvent.keyboard('29')
    expect(dateTimePart(START, 'Month')).toHaveFocus()
    await userEvent.keyboard('01')
    expect(dateTimePart(START, 'Hour')).toHaveFocus()
    expect(dateTimePart(START, 'Year')).toHaveValue('2027')
  })

  it('moves on after a single day digit only when no two-digit day can start with it', async () => {
    renderDialog(null)
    const day = dateTimePart(START, 'Day')

    await userEvent.click(day)
    await userEvent.keyboard('3')
    expect(day).toHaveFocus()
    await userEvent.clear(day)
    await userEvent.keyboard('4')
    expect(dateTimePart(START, 'Month')).toHaveFocus()
    // Likewise a month of 2-9 is complete at one digit, 1 is not (10-12).
    await userEvent.keyboard('1')
    expect(dateTimePart(START, 'Month')).toHaveFocus()
    await userEvent.keyboard('{Backspace}7')
    expect(dateTimePart(START, 'Hour')).toHaveFocus()
  })

  it('fills the year when a one-digit month is left', async () => {
    useToday()
    renderDialog(null)
    await userEvent.click(dateTimePart(START, 'Month'))
    await userEvent.keyboard('1')
    expect(dateTimePart(START, 'Year')).toHaveValue('')
    await userEvent.tab()

    expect(dateTimePart(START, 'Year')).toHaveValue('2027')
  })

  it.each([
    ['01', '15', '2027'], // 15 Jan 2027 is 42 days ahead, 15 Jan 2026 is 323 days back
    ['11', '20', '2026'], // a recent past date stays in this year
    ['12', '04', '2026'], // today
    ['06', '04', '2027'], // 4 Jun 2027 is 182 days ahead, 4 Jun 2026 is 183 back
  ])('fills month %s with day %s as year %s', (month, day, year) => {
    useToday()
    renderDialog(null)
    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: day } })
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: month } })

    expect(dateTimePart(START, 'Year')).toHaveValue(year)
  })

  it('fills the year from the month alone, preferring the future on a tie', () => {
    useToday()
    renderDialog(null)

    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '01' } })
    expect(dateTimePart(START, 'Year')).toHaveValue('2027')
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '11' } })
    expect(dateTimePart(START, 'Year')).toHaveValue('2026')
    // June is six months back and six months ahead.
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '06' } })
    expect(dateTimePart(START, 'Year')).toHaveValue('2027')
  })

  it('re-fills an auto-filled year when the day changes, but never a year the user typed', () => {
    useToday()
    renderDialog(null)
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '06' } })
    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: '01' } }) // 1 Jun 2026 is 186 days back, 2027 is 179 ahead
    expect(dateTimePart(START, 'Year')).toHaveValue('2027')
    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: '10' } }) // 10 Jun 2026 is 177 days back
    expect(dateTimePart(START, 'Year')).toHaveValue('2026')

    fireEvent.change(dateTimePart(START, 'Year'), { target: { value: '2030' } })
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '01' } })
    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: '15' } })
    expect(dateTimePart(START, 'Year')).toHaveValue('2030')
  })

  it('does not change the year of a stage being edited when its month changes', () => {
    useToday()
    renderDialog(STAGE)
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '01' } })

    expect(dateTimeValue(START)).toBe('2026-01-29T13:00')
  })

  it('works the same way in the end field', async () => {
    useToday()
    renderDialog(null)
    await userEvent.click(dateTimePart(END, 'Day'))
    await userEvent.keyboard('0501')

    expect(dateTimePart(END, 'Year')).toHaveValue('2027')
    expect(dateTimePart(END, 'Hour')).toHaveFocus()
  })

  it('sets an empty end to 30 minutes after the start once the start is complete', async () => {
    useToday()
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Tech interview')
    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: '07' } })
    fireEvent.change(dateTimePart(START, 'Month'), { target: { value: '12' } })
    expect(dateTimeValue(END)).toBe('')

    fireEvent.change(dateTimePart(START, 'Hour'), { target: { value: '23' } })
    fireEvent.change(dateTimePart(START, 'Minute'), { target: { value: '45' } })
    expect(dateTimeValue(END)).toBe('2026-12-08T00:15')

    // Later start changes leave the end alone.
    fireEvent.change(dateTimePart(START, 'Hour'), { target: { value: '10' } })
    fireEvent.change(dateTimePart(START, 'Minute'), { target: { value: '00' } })
    expect(dateTimeValue(END)).toBe('2026-12-08T00:15')

    await userEvent.click(save())
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ scheduledAt: new Date(2026, 11, 7, 10).toISOString(), scheduledEndAt: new Date(2026, 11, 8, 0, 15).toISOString() }),
    )
  })

  it('waits for both minute digits before setting the end', async () => {
    useToday()
    renderDialog(null)
    await userEvent.click(dateTimePart(START, 'Day'))
    await userEvent.keyboard('0712')
    expect(dateTimePart(START, 'Hour')).toHaveFocus()
    await userEvent.keyboard('13')
    expect(dateTimePart(START, 'Minute')).toHaveFocus()

    await userEvent.keyboard('2')
    expect(dateTimeValue(END)).toBe('')
    await userEvent.keyboard('5')
    expect(dateTimeValue(END)).toBe('2026-12-07T13:55')
  })

  it('does not touch an end that is already set when the start becomes complete', () => {
    renderDialog(null)
    setDateTime(END, '2026-10-29T16:00')
    setDateTime(START, '2026-10-29T13:00')

    expect(dateTimeValue(END)).toBe('2026-10-29T16:00')
  })

  it('shows an impossible date as an error and blocks saving until it is fixed', async () => {
    const onSubmit = renderDialog(null)
    await userEvent.type(screen.getByLabelText(/Stage name/), 'Tech interview')
    setDateTime(START, '2026-02-31T13:00')

    expect(within(dateTimeGroup(START)).getByText('Not a valid date')).toBeInTheDocument()
    expect(save()).toBeDisabled()

    fireEvent.change(dateTimePart(START, 'Day'), { target: { value: '28' } })
    expect(screen.queryByText('Not a valid date')).not.toBeInTheDocument()
    await userEvent.click(save())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: new Date(2026, 1, 28, 13).toISOString() }))
  })

  it('blocks saving a partly entered date or time, and clearing every part means no time at all', async () => {
    const onSubmit = renderDialog(STAGE)
    fireEvent.change(dateTimePart(START, 'Hour'), { target: { value: '' } })
    fireEvent.change(dateTimePart(START, 'Minute'), { target: { value: '' } })

    expect(within(dateTimeGroup(START)).getByText('Enter the day, month, year and time')).toBeInTheDocument()
    expect(save()).toBeDisabled()

    setDateTime(END, '')
    for (const part of ['Day', 'Month', 'Year'] as const) {
      fireEvent.change(dateTimePart(START, part), { target: { value: '' } })
    }
    expect(save()).toBeEnabled()
    await userEvent.click(save())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scheduledAt: null, scheduledEndAt: null }))
  })
})
