import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')

const low = makeTicket({
  id: 'low',
  subject: 'Low and newest',
  email: 'low@example.com',
  priority: 'low',
  createdAt: '2026-11-03T00:00:00Z',
})
const high = makeTicket({
  id: 'high',
  subject: 'High and oldest',
  email: 'high@example.com',
  priority: 'high',
  createdAt: '2026-11-01T00:00:00Z',
})

beforeEach(() => {
  vi.mocked(fetchTickets).mockReset().mockResolvedValue([low, high])
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
})

const searchBox = () => screen.getByRole('searchbox', { name: 'Search tickets' })
const statusFilter = () => screen.getByRole('combobox', { name: 'Status' })
const sortSelect = () => screen.getByRole('combobox', { name: 'Sort by' })
const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

async function setup() {
  const user = userEvent.setup()
  render(<TicketBoard />)
  await act(async () => {})
  return user
}

describe('TicketBoard loading', () => {
  it('loads open tickets when the page opens', async () => {
    await setup()

    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(statusFilter()).toHaveValue('open')
    expect(subjects()).toEqual(['Low and newest', 'High and oldest'])
  })

  it.each(['closed', 'all'])('loads %s tickets when chosen', async (status) => {
    const user = await setup()

    await user.selectOptions(statusFilter(), status)

    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status })
  })

  it.each([
    [[], 'No tickets found.'],
    [[low], '1 ticket'],
    [[low, high], '2 tickets'],
  ])('describes the result %#', async (tickets, message) => {
    vi.mocked(fetchTickets).mockResolvedValue(tickets)

    await setup()

    expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`^${message}$`))
  })

  it('says it is loading and keeps earlier results on screen', async () => {
    const user = await setup()
    const request = deferred<Ticket[]>()
    vi.mocked(fetchTickets).mockReturnValue(request.promise)

    await user.selectOptions(statusFilter(), 'all')

    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
    expect(subjects()).toHaveLength(2)

    await act(async () => request.resolve([high]))

    expect(screen.getByRole('status')).toHaveTextContent('1 ticket')
    expect(subjects()).toEqual(['High and oldest'])
  })

  it('ignores a response to an earlier filter', async () => {
    const user = await setup()
    const closed = deferred<Ticket[]>()
    vi.mocked(fetchTickets).mockReturnValueOnce(closed.promise).mockResolvedValueOnce([high])

    await user.selectOptions(statusFilter(), 'closed')
    await user.selectOptions(statusFilter(), 'all')
    await act(async () => closed.resolve([low]))

    expect(subjects()).toEqual(['High and oldest'])
    expect(screen.getByRole('status')).toHaveTextContent('1 ticket')
  })

  it('offers a retry after a failure and shows the list when it works', async () => {
    vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
    const user = await setup()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('2 tickets')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(subjects()).toHaveLength(2)
  })

  // KNOWN BUG, requirement 4. `it.fails` passes while the bug exists; once it is
  // fixed this test will be reported as failing, so change it back to `it`.
  it.fails('says it is loading when the filter is changed back before the other request ends', async () => {
    const user = await setup()
    vi.mocked(fetchTickets).mockReturnValue(deferred<Ticket[]>().promise)

    await user.selectOptions(statusFilter(), 'closed')
    await user.selectOptions(statusFilter(), 'open')

    expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
  })
})

describe('TicketBoard search', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const type = (value: string) => fireEvent.change(searchBox(), { target: { value } })
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  it('sends one request once typing has paused for 300 ms', async () => {
    await setup()
    vi.mocked(fetchTickets).mockClear()

    type('p')
    await wait(200)
    type('pr')
    await wait(200)
    type('pri')
    await wait(299)
    expect(fetchTickets).not.toHaveBeenCalled()

    await wait(1)
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: 'pri', status: 'open' })
  })

  it('ignores spaces around the search text', async () => {
    await setup()
    vi.mocked(fetchTickets).mockClear()

    type('  printer  ')
    await wait(300)
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: 'printer', status: 'open' })

    type('printer    ')
    await wait(300)
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it('ignores a response to an earlier search', async () => {
    await setup()
    const slow = deferred<Ticket[]>()
    vi.mocked(fetchTickets).mockReturnValueOnce(slow.promise).mockResolvedValueOnce([high])

    type('lo')
    await wait(300)
    type('high')
    await wait(300)
    await act(async () => slow.resolve([low]))

    expect(subjects()).toEqual(['High and oldest'])
  })
})

describe('TicketBoard list', () => {
  it('sorts by priority and back to newest', async () => {
    const user = await setup()

    await user.selectOptions(sortSelect(), 'priority')
    expect(subjects()).toEqual(['High and oldest', 'Low and newest'])

    await user.selectOptions(sortSelect(), 'newest')
    expect(subjects()).toEqual(['Low and newest', 'High and oldest'])
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it('keeps the same tickets expanded when the order changes', async () => {
    const user = await setup()
    await user.click(screen.getByRole('button', { name: 'Show details: Low and newest' }))

    await user.selectOptions(sortSelect(), 'priority')

    expect(
      screen.getByRole('button', { name: 'Hide details: Low and newest' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Show details: High and oldest' }),
    ).toBeInTheDocument()
    expect(screen.getByText('low@example.com')).toBeInTheDocument()
    expect(screen.queryByText('high@example.com')).not.toBeInTheDocument()
  })

  it('reloads the list after a ticket is created', async () => {
    const user = await setup()
    const added = makeTicket({ id: 'new', subject: 'Screen flickers' })
    vi.mocked(fetchTickets).mockResolvedValue([added, low, high])

    await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Screen flickers')
    await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'sam@example.com')
    await user.click(screen.getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByText('3 tickets')).toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    expect(subjects()).toContain('Screen flickers')
  })

  async function closeHighTicket(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Close ticket: High and oldest' }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }),
    )
  }

  const highCloseButton = () =>
    screen.queryByRole('button', { name: 'Close ticket: High and oldest' })

  // Scoped to the row, because the status filter also has a "Closed" option.
  const highRow = () =>
    within(screen.getByRole('heading', { name: 'High and oldest' }).closest('li')!)

  it('keeps a closed ticket on screen and marks it Closed', async () => {
    const user = await setup()

    await closeHighTicket(user)

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('high')
    expect(highRow().getByText('Closed')).toBeInTheDocument()
    expect(highCloseButton()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'High and oldest' })).toHaveFocus()
  })

  // KNOWN BUG, requirement 11: the older response overwrites the closed status.
  // Change `it.fails` back to `it` once fixed.
  it.fails('stays closed when a list request that was already running finishes', async () => {
    const user = await setup()
    const list = deferred<Ticket[]>()
    vi.mocked(fetchTickets).mockReturnValue(list.promise)
    await user.selectOptions(statusFilter(), 'all')

    await closeHighTicket(user)
    // The response was prepared before the ticket was closed.
    await act(async () => list.resolve([low, high]))

    expect(highCloseButton()).not.toBeInTheDocument()
    expect(highRow().getByText('Closed')).toBeInTheDocument()
  })
})
