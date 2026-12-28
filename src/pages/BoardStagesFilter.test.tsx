import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as boardApi from '../api/board'
import type { BoardCard } from '../api/board'
import * as settingsApi from '../api/settings'
import { TicketDrawerProvider } from '../board/TicketDrawerContext'
import { BoardPage } from './BoardPage'

const NOW = new Date().toISOString()

function card(applicationId: number, title: string, statusCode: string, stageCount: number, country: string | null = null): BoardCard {
  return {
    applicationId, jobId: applicationId * 10, companyName: 'Acme', title, country, city: null, workModel: null, fitScore: null,
    statusCode, starred: false, stageCount, discoveredAt: NOW, createdAt: NOW,
  }
}

const CARDS = [
  card(1, 'No Stages', 'NEW', 0, 'Germany'),
  card(2, 'One Stage', 'NEW', 1, 'Germany'),
  card(3, 'Two Stages', 'INTERVIEW_PROCESS', 2, 'Israel'),
  card(4, 'Four Stages Hidden', 'REJECTED', 4), // column hidden in settings
]
const titles = () => CARDS.map((c) => c.title).filter((t) => screen.queryByText(t))
const stagesBox = () => screen.getByRole('combobox', { name: 'Interview stages' })

async function optionLabels() {
  await userEvent.click(stagesBox())
  const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
  await userEvent.keyboard('{Escape}')
  return labels
}

async function select(box: string, name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: box }))
  await userEvent.click(screen.getByRole('option', { name }))
}

async function renderBoard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <TicketDrawerProvider>
        <BoardPage />
      </TicketDrawerProvider>
    </QueryClientProvider>,
  )
  await screen.findByText('No Stages')
  return client
}

describe('Board Interview stages filter', () => {
  beforeEach(() => {
    vi.spyOn(boardApi, 'fetchBoard').mockResolvedValue(CARDS)
    vi.spyOn(settingsApi, 'fetchSettings').mockResolvedValue({
      theme: 'SYSTEM', timezone: 'UTC', visibleBoardStatuses: ['NEW', 'INTERVIEW_PROCESS'], minimumFitScore: 70, aiProvider: null,
      aiModel: null, anthropicApiKeyConfigured: false, geminiApiKeyConfigured: false,
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows every ticket by default and offers only counts that exist, hidden columns included', async () => {
    await renderBoard()
    expect(stagesBox()).toHaveTextContent('All stages')
    await waitFor(() => expect(titles()).toEqual(['No Stages', 'One Stage', 'Two Stages']))
    expect(await optionLabels()).toEqual(['All stages', '1+ stages', '2+ stages', '4+ stages'])
  })

  it('keeps offering the counts of tickets that other filters hide', async () => {
    await renderBoard()
    await select('Country', 'Germany')
    expect(titles()).toEqual(['No Stages', 'One Stage'])
    expect(await optionLabels()).toEqual(['All stages', '1+ stages', '2+ stages', '4+ stages'])
  })

  it('works alongside another filter and resets with Clear filters', async () => {
    await renderBoard()
    await select('Interview stages', '1+ stages')
    expect(titles()).toEqual(['One Stage', 'Two Stages'])
    await select('Country', 'Germany')
    expect(titles()).toEqual(['One Stage'])

    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(stagesBox()).toHaveTextContent('All stages')
    expect(titles()).toEqual(['No Stages', 'One Stage', 'Two Stages'])
    expect(boardApi.fetchBoard).toHaveBeenCalledTimes(1)
  })

  it('updates the options when stage counts change and keeps a selection that is still available', async () => {
    const client = await renderBoard()
    await select('Interview stages', '2+ stages')
    expect(titles()).toEqual(['Two Stages'])

    // One Stage gets four more stages; its old count is gone, its new one is offered.
    act(() => client.setQueryData(['board'], CARDS.map((c) => (c.applicationId === 2 ? { ...c, stageCount: 5 } : c))))
    await waitFor(() => expect(titles()).toEqual(['One Stage', 'Two Stages']))
    expect(stagesBox()).toHaveTextContent('2+ stages')
    expect(await optionLabels()).toEqual(['All stages', '2+ stages', '4+ stages', '5+ stages'])
  })

  it('resets to All stages when the selected count no longer exists, even if higher ones do', async () => {
    const client = await renderBoard()
    await select('Interview stages', '2+ stages')

    act(() => client.setQueryData(['board'], CARDS.map((c) => (c.applicationId === 3 ? { ...c, stageCount: 3 } : c))))
    await waitFor(() => expect(stagesBox()).toHaveTextContent('All stages'))
    expect(titles()).toEqual(['No Stages', 'One Stage', 'Two Stages'])
    expect(await optionLabels()).toEqual(['All stages', '1+ stages', '3+ stages', '4+ stages'])

    // The count coming back later does not silently re-apply the old selection.
    act(() => client.setQueryData(['board'], CARDS))
    expect(await optionLabels()).toEqual(['All stages', '1+ stages', '2+ stages', '4+ stages'])
    expect(stagesBox()).toHaveTextContent('All stages')
  })
})
