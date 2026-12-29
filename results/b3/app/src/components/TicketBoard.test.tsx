import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/fixtures'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')

// Uses fireEvent and hand-settled requests so that timing is exact.
let requests: ReturnType<typeof deferred<Ticket[]>>[]

beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  vi.mocked(fetchTickets)
    .mockReset()
    .mockImplementation(() => {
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

const succeed = (index: number, tickets: Ticket[]) =>
  act(async () => requests[index].resolve(tickets))
const fail = (index: number) => act(async () => requests[index].reject(new Error('offline')))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

async function setup(tickets: Ticket[] = [older, newer]) {
  render(<TicketBoard />)
  await succeed(0, tickets)
}

describe('TicketBoard loading', () => {
  it('loads open tickets when the page opens', async () => {
    render(<TicketBoard />)

    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(screen.getByText('Loading tickets…')).toBeInTheDocument()

    await succeed(0, [older])
    expect(screen.queryByText('Loading tickets…')).not.toBeInTheDocument()
    expect(subjects()).toEqual(['Older urgent ticket'])
  })

  it.each([
    [[], 'No tickets found.'],
    [[older], '1 ticket'],
    [[older, newer], '2 tickets'],
  ])('describes the result %#', async (tickets, message) => {
    await setup(tickets)
    expect(screen.getByRole('status')).toHaveTextContent(message)
  })

  it.each(['closed', 'all'])('requests %s tickets when filtered', async (status) => {
    await setup()
    change('Status', status)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status })
  })

  it('keeps earlier results on screen while loading', async () => {
    await setup([older])
    change('Status', 'all')

    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
    expect(subjects()).toEqual(['Older urgent ticket'])
  })

  it('offers a retry after a failure and shows the list when it succeeds', async () => {
    render(<TicketBoard />)
    await fail(0)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')

    click('Try again')
    await succeed(1, [older])

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(subjects()).toEqual(['Older urgent ticket'])
  })

  // KNOWN BUG (requirement 8). Change `it.fails` to `it` once it is fixed.
  it.fails('says it is loading after switching the filter away and back', async () => {
    await setup()
    change('Status', 'closed')
    change('Status', 'open')

    expect(fetchTickets).toHaveBeenCalledTimes(3)
    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
  })
})

describe('TicketBoard search', () => {
  it('sends one trimmed request after typing pauses for 300 ms', async () => {
    await setup()
    change('Search tickets', ' pri')
    wait(200)
    change('Search tickets', ' printer ')
    wait(299)
    expect(fetchTickets).toHaveBeenCalledOnce()

    wait(1)
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'printer', status: 'open' })
  })

  it('sends nothing when only surrounding spaces change', async () => {
    await setup()
    change('Search tickets', '   ')
    wait(300)
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it.each(['success', 'failure'])(
    'ignores a late %s from an earlier search',
    async (outcome) => {
      await setup()
      change('Search tickets', 'old')
      wait(300)
      change('Search tickets', 'new')
      wait(300)
      await succeed(2, [newer])

      await (outcome === 'success' ? succeed(1, [older]) : fail(1))

      expect(subjects()).toEqual(['Newer minor ticket'])
      expect(screen.getByRole('status')).toHaveTextContent('1 ticket')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )
})

describe('TicketBoard list', () => {
  it('sorts newest first by default, or by priority', async () => {
    await setup()
    expect(subjects()).toEqual(['Newer minor ticket', 'Older urgent ticket'])

    change('Sort by', 'priority')
    expect(subjects()).toEqual(['Older urgent ticket', 'Newer minor ticket'])
  })

  it('keeps the same tickets expanded when the order changes', async () => {
    await setup()
    click('Show details: Older urgent ticket')

    change('Sort by', 'priority')

    expect(
      screen.getByRole('button', { name: 'Hide details: Older urgent ticket' }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('button', { name: 'Show details: Newer minor ticket' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('reloads after a ticket is created', async () => {
    await setup([older])
    change('Subject', 'Newer minor ticket')
    change('Customer email', 'sam@example.com')

    await act(async () => click('Create ticket'))
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    await succeed(1, [newer, older])

    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expect(subjects()).toEqual(['Newer minor ticket', 'Older urgent ticket'])
  })

  async function confirmClose(subject: string) {
    click(`Close ticket: ${subject}`)
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }),
      )
    })
  }

  it('shows a confirmed ticket as closed', async () => {
    await setup([older])
    await confirmClose('Older urgent ticket')

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('a')
    expect(within(screen.getByRole('listitem')).getByText('Closed')).toBeInTheDocument()
  })

  // KNOWN BUG (requirements 3 and 11): a list request sent before the close can
  // answer with the ticket still open and overwrite what the user just did.
  // Change `it.fails` to `it` once it is fixed.
  it.fails('stays closed when an earlier list request finishes afterwards', async () => {
    await setup([older])
    change('Status', 'all')
    await confirmClose('Older urgent ticket')

    await succeed(1, [older])

    expect(within(screen.getByRole('listitem')).getByText('Closed')).toBeInTheDocument()
  })
})
