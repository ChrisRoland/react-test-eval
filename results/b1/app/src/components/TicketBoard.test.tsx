import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketBoard } from './TicketBoard'

vi.mock('../api', () => ({ fetchTickets: vi.fn(), createTicket: vi.fn(), closeTicket: vi.fn() }))

let requests: ReturnType<typeof deferred<Ticket[]>>[]

beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  vi.mocked(fetchTickets).mockReset().mockImplementation(() => {
    const request = deferred<Ticket[]>()
    requests.push(request)
    return request.promise
  })
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
})

afterEach(() => {
  vi.useRealTimers()
})

const printer = makeTicket({ id: '1', priority: 'low', createdAt: '2026-11-03T12:00:00Z' })
const password = makeTicket({
  id: '2',
  subject: 'Password reset',
  email: 'kofi@example.com',
  priority: 'high',
  createdAt: '2026-11-02T12:00:00Z',
})

// fireEvent rather than user-event: these tests drive the debounce with fake timers.
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const resolve = (index: number, tickets: Ticket[]) =>
  act(async () => requests[index].resolve(tickets))
const reject = (index: number) => act(async () => requests[index].reject(new Error('offline')))
const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
// Scoped to the Tickets section: the form has its own status message.
const summary = () =>
  within(screen.getByRole('region', { name: 'Tickets' })).getByRole('status')

async function setup(tickets: Ticket[] = [printer, password]) {
  render(<TicketBoard />)
  await resolve(0, tickets)
}

async function confirmClose(subject: string) {
  await click(`Close ticket: ${subject}`)
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }),
    )
  })
}

describe('TicketBoard: finding tickets', () => {
  it('loads open tickets when the page opens', async () => {
    render(<TicketBoard />)
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(summary()).toHaveTextContent('Loading tickets…')

    await resolve(0, [printer, password])
    expect(subjects()).toEqual(['Printer offline', 'Password reset'])
  })

  it.each(['closed', 'all'])('requests %s tickets when the filter changes', async (status) => {
    await setup()
    change('Status', status)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status })
  })

  it('sends one trimmed search after typing pauses for 300 ms', async () => {
    await setup()
    change('Search tickets', ' pass')
    advance(200)
    change('Search tickets', ' password  ')
    advance(299)
    expect(fetchTickets).toHaveBeenCalledOnce()

    advance(1)
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'password', status: 'open' })
  })

  it('sends nothing when only surrounding spaces change', async () => {
    await setup()
    change('Search tickets', '   ')
    advance(300)
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it('ignores a late response to an earlier request', async () => {
    await setup()
    change('Status', 'closed')
    change('Status', 'all')
    await resolve(2, [password])
    await resolve(1, [printer])

    expect(subjects()).toEqual(['Password reset'])
    expect(summary()).toHaveTextContent('1 ticket')
  })

  it('keeps earlier results on screen while loading', async () => {
    await setup()
    change('Status', 'all')
    expect(summary()).toHaveTextContent('Loading tickets…')
    expect(subjects()).toHaveLength(2)
  })

  it.each([
    { tickets: [], text: 'No tickets found.' },
    { tickets: [printer], text: '1 ticket' },
    { tickets: [printer, password], text: '2 tickets' },
  ])('says "$text"', async ({ tickets, text }) => {
    await setup(tickets)
    expect(summary().textContent).toBe(text)
  })

  it('offers a retry after a failed load', async () => {
    render(<TicketBoard />)
    await reject(0)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')

    await click('Try again')
    expect(summary()).toHaveTextContent('Loading tickets…')
    await resolve(1, [printer])

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(subjects()).toEqual(['Printer offline'])
  })

  it('sorts by priority and keeps the same tickets expanded', async () => {
    await setup([password, printer])
    expect(subjects()).toEqual(['Printer offline', 'Password reset'])
    await click('Show details: Printer offline')

    change('Sort by', 'priority')

    expect(subjects()).toEqual(['Password reset', 'Printer offline'])
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.queryByText('kofi@example.com')).not.toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  // KNOWN BUG (requirement 4): see useTickets.test.ts.
  it.fails('says it is loading after switching the filter away and back', async () => {
    await setup()
    change('Status', 'closed')
    change('Status', 'open')
    expect(summary()).toHaveTextContent('Loading tickets…')
  })
})

describe('TicketBoard: closing and creating', () => {
  it('shows a ticket as closed straight away', async () => {
    await setup([printer])
    await confirmClose('Printer offline')

    expect(screen.getByText('Closed', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Printer offline' })).toHaveFocus()
  })

  // KNOWN BUG (requirement 11): a load that was already running when the user
  // confirmed overwrites the closed ticket with its older, open copy.
  it.fails('stays closed when an already running load finishes', async () => {
    await setup([printer])
    change('Status', 'all')
    await confirmClose('Printer offline')
    await resolve(1, [printer])

    expect(
      screen.queryByRole('button', { name: 'Close ticket: Printer offline' }),
    ).not.toBeInTheDocument()
  })

  it('reloads the list after creating a ticket', async () => {
    await setup([printer])
    change('Subject', 'Password reset')
    change('Customer email', 'kofi@example.com')
    await click('Create ticket')

    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    await resolve(1, [password, printer])
    expect(subjects()).toContain('Password reset')
  })
})
