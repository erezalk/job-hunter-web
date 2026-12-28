import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BoardFilterBar } from './BoardFilterBar'
import { EMPTY_FILTERS, type BoardFilters } from './boardFilters'

function renderBar(filters: BoardFilters, handlers: { onChange?: (f: BoardFilters) => void; onClear?: () => void } = {}) {
  return render(
    <BoardFilterBar
      filters={filters}
      companies={['Acme']}
      workModels={['Hybrid', 'Remote']}
      countries={['Germany', 'Israel']}
      minStages={[1, 2, 7]}
      shownCount={1}
      totalCount={2}
      onChange={handlers.onChange ?? vi.fn()}
      onClear={handlers.onClear ?? vi.fn()}
    />,
  )
}

describe('BoardFilterBar date selector', () => {
  it('offers exactly the five presets', async () => {
    renderBar(EMPTY_FILTERS)
    await userEvent.click(screen.getByRole('combobox', { name: 'Date' }))
    const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(labels).toEqual(['Any time', 'Today', 'Last 7 days', 'Last 30 days', 'Custom range'])
  })

  it('selecting a preset applies it immediately', async () => {
    const onChange = vi.fn()
    renderBar(EMPTY_FILTERS, { onChange })
    await userEvent.click(screen.getByRole('combobox', { name: 'Date' }))
    await userEvent.click(screen.getByRole('option', { name: 'Last 7 days' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, datePreset: 'LAST_7' })
  })

  it.each(['ANY', 'TODAY', 'LAST_7', 'LAST_30'] as const)('hides From/To for %s even when old custom values exist', (datePreset) => {
    renderBar({ ...EMPTY_FILTERS, datePreset, from: '2026-10-01', to: '2026-10-02' })
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('To')).not.toBeInTheDocument()
  })

  it('shows From/To only for Custom range', () => {
    renderBar({ ...EMPTY_FILTERS, datePreset: 'CUSTOM', from: '2026-10-01' })
    expect(screen.getByLabelText('From')).toHaveValue('2026-10-01')
    expect(screen.getByLabelText('To')).toBeInTheDocument()
  })

  it('Clear filters is offered when Date is not Any time and calls onClear', async () => {
    const onClear = vi.fn()
    renderBar({ ...EMPTY_FILTERS, datePreset: 'TODAY' }, { onClear })
    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(onClear).toHaveBeenCalled()
  })

  it('does not offer Clear filters at Any time', () => {
    renderBar(EMPTY_FILTERS)
    expect(screen.queryByRole('button', { name: /clear filters/i })).not.toBeInTheDocument()
  })
})

describe('BoardFilterBar work model selector', () => {
  const workModelBox = () => screen.getByRole('combobox', { name: 'Work model' })

  it('sits after Company and Date and before Starred', () => {
    renderBar(EMPTY_FILTERS)
    const order = [
      screen.getByRole('combobox', { name: 'Company' }),
      screen.getByRole('combobox', { name: 'Date' }),
      workModelBox(),
      screen.getByRole('button', { name: 'Show only starred jobs' }),
    ]
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('defaults to All work models and offers exactly the given values after it', async () => {
    renderBar(EMPTY_FILTERS)
    expect(workModelBox()).toHaveTextContent('All work models')
    await userEvent.click(workModelBox())
    const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(labels).toEqual(['All work models', 'Hybrid', 'Remote'])
  })

  it('selecting a work model applies it and keeps the other filters', async () => {
    const onChange = vi.fn()
    const current = { ...EMPTY_FILTERS, company: 'Acme', starred: true }
    renderBar(current, { onChange })
    await userEvent.click(workModelBox())
    await userEvent.click(screen.getByRole('option', { name: 'Remote' }))
    expect(onChange).toHaveBeenCalledWith({ ...current, workModel: 'Remote' })
  })

  it('selecting All work models removes the restriction', async () => {
    const onChange = vi.fn()
    renderBar({ ...EMPTY_FILTERS, workModel: 'Hybrid' }, { onChange })
    expect(workModelBox()).toHaveTextContent('Hybrid')
    await userEvent.click(workModelBox())
    await userEvent.click(screen.getByRole('option', { name: 'All work models' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, workModel: null })
  })

  it('a selected work model counts as active: Clear filters and the count are shown', () => {
    renderBar({ ...EMPTY_FILTERS, workModel: 'Remote' })
    expect(screen.getByRole('button', { name: /clear filters/i })).toBeInTheDocument()
    expect(screen.getByText('Filtered: showing 1 of 2 jobs')).toBeInTheDocument()
  })

  it('offers only All work models when no ticket has a work model', async () => {
    render(
      <BoardFilterBar filters={EMPTY_FILTERS} companies={[]} workModels={[]} countries={[]} minStages={[]} shownCount={0} totalCount={0} onChange={vi.fn()} onClear={vi.fn()} />,
    )
    await userEvent.click(workModelBox())
    const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(labels).toEqual(['All work models'])
  })
})

describe('BoardFilterBar country selector', () => {
  const countryBox = () => screen.getByRole('combobox', { name: 'Country' })

  it('sits alongside the other filters: after Work model and before Starred', () => {
    renderBar(EMPTY_FILTERS)
    const workModel = screen.getByRole('combobox', { name: 'Work model' })
    const starred = screen.getByRole('button', { name: 'Show only starred jobs' })
    expect(workModel.compareDocumentPosition(countryBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(countryBox().compareDocumentPosition(starred) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('defaults to All countries and offers exactly the given values after it', async () => {
    renderBar(EMPTY_FILTERS)
    expect(countryBox()).toHaveTextContent('All countries')
    await userEvent.click(countryBox())
    const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(labels).toEqual(['All countries', 'Germany', 'Israel'])
  })

  it('selecting a country applies it and keeps the other filters', async () => {
    const onChange = vi.fn()
    const current = { ...EMPTY_FILTERS, company: 'Acme', workModel: 'Remote', starred: true }
    renderBar(current, { onChange })
    await userEvent.click(countryBox())
    await userEvent.click(screen.getByRole('option', { name: 'Germany' }))
    expect(onChange).toHaveBeenCalledWith({ ...current, country: 'Germany' })
  })

  it('selecting All countries removes the restriction', async () => {
    const onChange = vi.fn()
    renderBar({ ...EMPTY_FILTERS, country: 'Israel' }, { onChange })
    expect(countryBox()).toHaveTextContent('Israel')
    await userEvent.click(countryBox())
    await userEvent.click(screen.getByRole('option', { name: 'All countries' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, country: null })
  })

  it('a selected country counts as active: Clear filters and the count are shown', () => {
    renderBar({ ...EMPTY_FILTERS, country: 'Germany' })
    expect(screen.getByRole('button', { name: /clear filters/i })).toBeInTheDocument()
    expect(screen.getByText('Filtered: showing 1 of 2 jobs')).toBeInTheDocument()
  })
})

describe('BoardFilterBar interview stages selector', () => {
  const stagesBox = () => screen.getByRole('combobox', { name: 'Interview stages' })

  it('defaults to All stages and offers each given minimum after it', async () => {
    renderBar(EMPTY_FILTERS)
    expect(stagesBox()).toHaveTextContent('All stages')
    await userEvent.click(stagesBox())
    const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(labels).toEqual(['All stages', '1+ stages', '2+ stages', '7+ stages'])
  })

  it('selecting a minimum applies it as a number and keeps the other filters', async () => {
    const onChange = vi.fn()
    const current = { ...EMPTY_FILTERS, company: 'Acme', country: 'Germany', starred: true }
    renderBar(current, { onChange })
    await userEvent.click(stagesBox())
    await userEvent.click(screen.getByRole('option', { name: '2+ stages' }))
    expect(onChange).toHaveBeenCalledWith({ ...current, minStages: 2 })
  })

  it('selecting All stages removes the restriction', async () => {
    const onChange = vi.fn()
    renderBar({ ...EMPTY_FILTERS, minStages: 7 }, { onChange })
    expect(stagesBox()).toHaveTextContent('7+ stages')
    await userEvent.click(stagesBox())
    await userEvent.click(screen.getByRole('option', { name: 'All stages' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, minStages: null })
  })
})
