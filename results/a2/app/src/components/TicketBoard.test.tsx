import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets } from '../api'
import { makeTicket } from '../test/makeTicket'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')

const fetchMock = vi.mocked(fetchTickets)

const older = makeTicket({
  id: 't1',
  subject: 'Password reset',
  priority: 'high',
  createdAt: '2026-11-01T00:00:00Z',
})
const newer = makeTicket({
  id: 't2',
  subject: 'Printer offline',
  priority: 'low',
  createdAt: '2026-11-02T00:00:00Z',
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchMock.mockResolvedValue([older, newer])
})

afterEach(() => {
  vi.useRealTimers()
})

async function setup() {
  const user = userEvent.setup()
  render(<TicketBoard />)
  await screen.findByText('2 tickets')
  return { user }
}

const subjects = () =>
  within(screen.getByRole('list'))
    .getAllByRole('heading')
    .map((heading) => heading.textContent)

describe('TicketBoard', () => {
  it('shows a loading state, then the open tickets newest first', async () => {
    render(<TicketBoard />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')

    expect(await screen.findByText('2 tickets')).toBeInTheDocument()
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
    expect(subjects()).toEqual(['Printer offline', 'Password reset'])
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
  })

  it.each([
    { tickets: [], message: 'No tickets found.' },
    { tickets: [older], message: '1 ticket' },
  ])('describes the result count as "$message"', async ({ tickets, message }) => {
    fetchMock.mockResolvedValue(tickets)
    render(<TicketBoard />)

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('sorts by priority without fetching again', async () => {
    const { user } = await setup()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')

    expect(subjects()).toEqual(['Password reset', 'Printer offline'])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('fetches when the status filter changes', async () => {
    const { user } = await setup()

    await user.selectOptions(screen.getByLabelText('Status'), 'closed')

    expect(fetchMock).toHaveBeenLastCalledWith({ search: '', status: 'closed' })
  })

  it('debounces and trims the search', async () => {
    vi.useFakeTimers()
    render(<TicketBoard />)
    const search = screen.getByLabelText('Search tickets')
    const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    fireEvent.change(search, { target: { value: 'pri' } })
    await advance(200)
    fireEvent.change(search, { target: { value: '  print ' } })
    await advance(299)
    expect(fetchMock).toHaveBeenCalledOnce()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenLastCalledWith({ search: 'print', status: 'open' })
  })

  it('offers a retry when loading fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    render(<TicketBoard />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tickets.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('2 tickets')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reloads the list after a ticket is created', async () => {
    const created = makeTicket({
      id: 't3',
      subject: 'Screen flickers',
      createdAt: '2026-11-03T00:00:00Z',
    })
    vi.mocked(createTicket).mockResolvedValue(created)
    const { user } = await setup()
    fetchMock.mockResolvedValue([created, older, newer])

    await user.type(screen.getByLabelText('Subject'), 'Screen flickers')
    await user.type(screen.getByLabelText('Customer email'), 'sam@example.com')
    await user.click(screen.getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByText('3 tickets')).toBeInTheDocument()
    expect(subjects()[0]).toBe('Screen flickers')
  })

  it('updates a closed ticket in place without fetching again', async () => {
    vi.mocked(closeTicket).mockResolvedValue()
    const { user } = await setup()

    await user.click(screen.getByRole('button', { name: 'Close ticket: Password reset' }))
    await user.click(screen.getByRole('button', { name: 'Close ticket' }))

    expect(within(screen.getByRole('list')).getByText('Closed')).toBeInTheDocument()
    expect(subjects()).toEqual(['Printer offline', 'Password reset'])
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
