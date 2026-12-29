import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')
const fetchMock = vi.mocked(fetchTickets)

const older = makeTicket({
  id: 'a',
  subject: 'Older urgent ticket',
  priority: 'high',
  createdAt: '2026-11-01T00:00:00Z',
})
const newer = makeTicket({
  id: 'b',
  subject: 'Newer minor ticket',
  priority: 'low',
  createdAt: '2026-11-02T00:00:00Z',
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchMock.mockResolvedValue([older, newer])
})

function setup() {
  const user = userEvent.setup()
  render(<TicketBoard />)
  return { user }
}

const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

const summary = (text: string) => screen.findByText(text, { selector: '[role="status"]' })

describe('TicketBoard', () => {
  it('shows a loading message, then the open tickets newest first', async () => {
    const request = deferred<Ticket[]>()
    fetchMock.mockReturnValue(request.promise)
    setup()

    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
    expect(fetchMock).toHaveBeenCalledWith({ search: '', status: 'open' })

    await act(async () => request.resolve([older, newer]))

    expect(screen.getByRole('status')).toHaveTextContent('2 tickets')
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
    expect(subjects()).toEqual(['Newer minor ticket', 'Older urgent ticket'])
  })

  it.each([
    { tickets: [], text: 'No tickets found.' },
    { tickets: [older], text: '1 ticket' },
  ])('summarises the results as "$text"', async ({ tickets, text }) => {
    fetchMock.mockResolvedValue(tickets)
    setup()
    expect(await summary(text)).toBeInTheDocument()
  })

  it('sorts by priority without refetching', async () => {
    const { user } = setup()
    await summary('2 tickets')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'priority')

    expect(subjects()).toEqual(['Older urgent ticket', 'Newer minor ticket'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refetches when the status changes', async () => {
    const { user } = setup()
    await summary('2 tickets')
    fetchMock.mockResolvedValue([older])

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'closed')

    expect(fetchMock).toHaveBeenLastCalledWith({ search: '', status: 'closed' })
    expect(await summary('1 ticket')).toBeInTheDocument()
  })

  it('searches once, with trimmed text, after typing stops', async () => {
    const { user } = setup()
    await summary('2 tickets')

    await user.type(screen.getByRole('searchbox', { name: 'Search tickets' }), '  vpn  ')

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith({ search: 'vpn', status: 'open' }),
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('shows an error and recovers with Try again', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { user } = setup()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tickets.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await summary('2 tickets')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reloads the list after a ticket is created', async () => {
    const created = makeTicket({ id: 'c', subject: 'Broken keyboard' })
    vi.mocked(createTicket).mockResolvedValue(created)
    const { user } = setup()
    await summary('2 tickets')
    fetchMock.mockResolvedValue([created, older, newer])

    await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Broken keyboard')
    await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'sam@example.com')
    await user.click(screen.getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByRole('heading', { name: 'Broken keyboard' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('marks a ticket closed after confirmation', async () => {
    vi.mocked(closeTicket).mockResolvedValue()
    const { user } = setup()
    await summary('2 tickets')

    await user.click(screen.getByRole('button', { name: 'Close ticket: Older urgent ticket' }))
    await user.click(screen.getByRole('button', { name: 'Close ticket' }))

    expect(closeTicket).toHaveBeenCalledWith('a')
    expect(screen.getByText('Closed', { selector: 'p' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Close ticket: Older urgent ticket' }),
    ).not.toBeInTheDocument()
  })
})
