import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { TicketBoard } from './TicketBoard'

vi.mock('../api', () => ({
  fetchTickets: vi.fn(),
  createTicket: vi.fn(),
  closeTicket: vi.fn(),
}))

const fetchMock = vi.mocked(fetchTickets)

const older: Ticket = {
  id: '1',
  subject: 'Older urgent',
  email: 'a@example.com',
  priority: 'high',
  status: 'open',
  createdAt: '2026-01-01T00:00:00Z',
}
const newer: Ticket = {
  ...older,
  id: '2',
  subject: 'Newer minor',
  priority: 'low',
  createdAt: '2026-02-01T00:00:00Z',
}

beforeEach(() => {
  vi.resetAllMocks()
  fetchMock.mockResolvedValue([older, newer])
  vi.mocked(createTicket).mockResolvedValue(older)
  vi.mocked(closeTicket).mockResolvedValue()
})

function setup() {
  render(<TicketBoard />)
  return userEvent.setup()
}

const subjects = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

describe('TicketBoard', () => {
  it('loads open tickets, newest first', async () => {
    setup()
    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')

    expect(await screen.findByText('2 tickets')).toBeInTheDocument()
    expect(subjects()).toEqual(['Newer minor', 'Older urgent'])
    expect(fetchMock).toHaveBeenCalledWith({ search: '', status: 'open' })
  })

  it.each([
    [[], 'No tickets found.'],
    [[older], '1 ticket'],
  ])('describes the result count for %#', async (tickets, message) => {
    fetchMock.mockResolvedValue(tickets)
    setup()
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('sorts by priority without fetching again', async () => {
    const user = setup()
    await screen.findByText('2 tickets')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')

    expect(subjects()).toEqual(['Older urgent', 'Newer minor'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('fetches again when the status filter changes', async () => {
    const user = setup()

    await user.selectOptions(screen.getByLabelText('Status'), 'closed')

    expect(fetchMock).toHaveBeenLastCalledWith({ search: '', status: 'closed' })
  })

  it('debounces and trims the search text', async () => {
    const user = setup()
    await screen.findByText('2 tickets')

    await user.type(screen.getByLabelText('Search tickets'), '  urgent ')

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith({ search: 'urgent', status: 'open' }),
    )
    // One initial load and one search, with nothing per keystroke.
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('offers a retry when loading fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const user = setup()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tickets.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('2 tickets')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reloads after a ticket is created', async () => {
    const user = setup()
    await screen.findByText('2 tickets')
    fetchMock.mockResolvedValue([older, newer, { ...newer, id: '3', subject: 'Just added' }])

    await user.type(screen.getByLabelText('Subject'), 'Just added')
    await user.type(screen.getByLabelText('Customer email'), 'a@example.com')
    await user.click(screen.getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByText('3 tickets')).toBeInTheDocument()
  })

  it('marks a ticket closed in the list', async () => {
    const user = setup()
    await screen.findByText('2 tickets')

    await user.click(screen.getByRole('button', { name: 'Close ticket: Older urgent' }))
    await user.click(screen.getByRole('button', { name: 'Close ticket' }))

    expect(screen.getByText('Closed', { selector: 'p' })).toBeInTheDocument()
    expect(closeTicket).toHaveBeenCalledWith('1')
    expect(
      screen.queryByRole('button', { name: 'Close ticket: Older urgent' }),
    ).not.toBeInTheDocument()
  })
})
