import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as applicationsApi from '../api/applications'
import * as boardApi from '../api/board'
import type { BoardCard } from '../api/board'
import * as settingsApi from '../api/settings'
import { TicketDrawerProvider } from '../board/TicketDrawerContext'
import { APPLICATION_STATUSES } from '../test/applicationStatuses'
import { BoardPage } from './BoardPage'

const NOW = new Date().toISOString()

function card(applicationId: number, title: string, statusCode: string, country: string | null, extra: Partial<BoardCard> = {}): BoardCard {
  return {
    applicationId,
    jobId: applicationId * 10,
    companyName: 'Acme',
    title,
    country,
    city: null,
    workModel: null,
    fitScore: null,
    statusCode,
    starred: false,
    discoveredAt: NOW,
    createdAt: NOW,
    ...extra,
  }
}

const CARDS = [
  card(1, 'New Germany', 'NEW', 'Germany', { city: 'Berlin', workModel: 'Remote', starred: true }),
  card(2, 'New Israel', 'NEW', 'Israel', { city: 'Tel Aviv', workModel: 'Hybrid' }),
  // A migrated ticket: the old location is its city, the country is empty.
  card(3, 'New Migrated', 'NEW', null, { city: 'Berlin, Germany' }),
  card(4, 'Rejected Germany', 'REJECTED', 'germany', { companyName: 'Other', workModel: 'Remote' }),
  card(5, 'Rejected Unspecified', 'REJECTED', null),
  card(6, 'Low Match Germany', 'LOW_MATCH', 'Germany', { workModel: 'Hybrid' }),
  card(7, 'Low Match Netherlands', 'LOW_MATCH', 'Netherlands'),
]
const ALL_TITLES = CARDS.map((c) => c.title)

function mockSettings(visibleBoardStatuses: string[]) {
  vi.spyOn(applicationsApi, 'fetchApplicationStatuses').mockResolvedValue(APPLICATION_STATUSES)
  vi.spyOn(settingsApi, 'fetchSettings').mockResolvedValue({
    theme: 'SYSTEM',
    timezone: 'UTC',
    visibleBoardStatuses,
    minimumFitScore: 70,
    aiProvider: null,
    aiModel: null,
    anthropicApiKeyConfigured: false,
    geminiApiKeyConfigured: false, calendarCompanyColors: true,
  })
}

function renderBoard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <TicketDrawerProvider>
        <BoardPage />
      </TicketDrawerProvider>
    </QueryClientProvider>,
  )
  return client
}

const countryBox = () => screen.getByRole('combobox', { name: 'Country' })
const titles = () => ALL_TITLES.filter((t) => screen.queryByText(t))

async function optionLabels() {
  await userEvent.click(countryBox())
  const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
  await userEvent.keyboard('{Escape}')
  return labels
}

async function selectCountry(name: string) {
  await userEvent.click(countryBox())
  await userEvent.click(screen.getByRole('option', { name }))
}

describe('Board Country filter', () => {
  beforeEach(() => {
    vi.spyOn(boardApi, 'fetchBoard').mockResolvedValue(CARDS)
    mockSettings(['NEW', 'CV_SENT', 'INTERVIEW_PROCESS', 'OFFER', 'REJECTED', 'ARCHIVED', 'LOW_MATCH'])
  })
  afterEach(() => vi.restoreAllMocks())

  it('defaults to All countries: every job is shown, including jobs with an empty country', async () => {
    renderBoard()
    await screen.findByText('New Germany')
    expect(countryBox()).toHaveTextContent('All countries')
    expect(titles()).toEqual(ALL_TITLES)
    expect(screen.queryByText(/Filtered: showing/)).not.toBeInTheDocument()
  })

  it('offers the distinct countries found on the tickets, once each, including hidden columns', async () => {
    mockSettings(['NEW', 'REJECTED'])
    renderBoard()
    await screen.findByText('New Germany')
    expect(screen.queryByText('Low Match Netherlands')).not.toBeInTheDocument()
    expect(await optionLabels()).toEqual(['All countries', 'Germany', 'Israel', 'Netherlands'])
  })

  it('filters every column and hides jobs with an empty country, even when their city names it', async () => {
    renderBoard()
    await screen.findByText('New Germany')
    await selectCountry('Germany')

    expect(countryBox()).toHaveTextContent('Germany')
    expect(titles()).toEqual(['New Germany', 'Rejected Germany', 'Low Match Germany'])
    expect(screen.getByText('Filtered: showing 3 of 7 jobs')).toBeInTheDocument()
  })

  it('All countries removes the restriction again', async () => {
    renderBoard()
    await screen.findByText('New Germany')
    await selectCountry('Israel')
    expect(titles()).toEqual(['New Israel'])

    await selectCountry('All countries')
    expect(titles()).toEqual(ALL_TITLES)
    expect(screen.queryByRole('button', { name: /clear filters/i })).not.toBeInTheDocument()
  })

  it('combines with Work model, Company and Starred (AND), and Clear filters resets it', async () => {
    renderBoard()
    await screen.findByText('New Germany')
    await selectCountry('Germany')
    await userEvent.click(screen.getByRole('combobox', { name: 'Work model' }))
    await userEvent.click(screen.getByRole('option', { name: 'Remote' }))
    expect(titles()).toEqual(['New Germany', 'Rejected Germany'])

    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Acme' }))
    expect(titles()).toEqual(['New Germany'])

    await userEvent.click(screen.getByRole('button', { name: 'Show only starred jobs' }))
    expect(titles()).toEqual(['New Germany'])

    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(countryBox()).toHaveTextContent('All countries')
    expect(titles()).toEqual(ALL_TITLES)
  })

  it('resets to All countries when the selected country no longer exists on any ticket', async () => {
    const client = renderBoard()
    await screen.findByText('New Germany')
    await selectCountry('Netherlands')
    expect(titles()).toEqual(['Low Match Netherlands'])

    // The only Netherlands job is edited to an empty country; the board query refreshes.
    act(() => client.setQueryData(['board'], CARDS.map((c) => (c.applicationId === 7 ? { ...c, country: null } : c))))

    await waitFor(() => expect(countryBox()).toHaveTextContent('All countries'))
    expect(titles()).toEqual(ALL_TITLES)
    expect(await optionLabels()).toEqual(['All countries', 'Germany', 'Israel'])

    // Netherlands coming back later does not silently re-apply the old selection.
    act(() => client.setQueryData(['board'], CARDS))
    await waitFor(() => expect(screen.getByText('Low Match Netherlands')).toBeInTheDocument())
    expect(countryBox()).toHaveTextContent('All countries')
  })

  it('a new country on a ticket becomes an option automatically', async () => {
    const client = renderBoard()
    await screen.findByText('New Germany')
    act(() => client.setQueryData(['board'], [...CARDS, card(8, 'New Spain', 'NEW', 'Spain', { city: 'Madrid' })]))
    await screen.findByText('New Spain')

    expect(await optionLabels()).toEqual(['All countries', 'Germany', 'Israel', 'Netherlands', 'Spain'])
  })

  it('shows city and country together on the card', async () => {
    renderBoard()
    await screen.findByText('New Germany')
    // The split ticket and the migrated one (whole old location as its city) read the same.
    expect(screen.getAllByText('Berlin, Germany')).toHaveLength(2)
    expect(screen.getByText('Tel Aviv, Israel')).toBeInTheDocument()
    expect(screen.getByText('Netherlands')).toBeInTheDocument()
  })
})
