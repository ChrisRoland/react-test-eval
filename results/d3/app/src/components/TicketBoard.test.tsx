import { render, screen, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from '../api'
import { advance, deferred, knownBug, makeTicket, setupUserWithFakeTimers } from '../test/helpers'
import { TicketBoard } from './TicketBoard'

vi.mock('../api', () => ({
  fetchTickets: vi.fn(),
  createTicket: vi.fn(),
  closeTicket: vi.fn(),
}))

let loads: ReturnType<typeof deferred<Ticket[]>>[]
let creates: ReturnType<typeof deferred<Ticket>>[]
let closes: ReturnType<typeof deferred<void>>[]
let user: ReturnType<typeof userEvent.setup>

function record<T>(list: ReturnType<typeof deferred<T>>[]) {
  const request = deferred<T>()
  list.push(request)
  return request.promise
}

beforeEach(() => {
  loads = []
  creates = []
  closes = []
  vi.resetAllMocks()
  vi.mocked(fetchTickets).mockImplementation(() => record(loads))
  vi.mocked(createTicket).mockImplementation(() => record(creates))
  vi.mocked(closeTicket).mockImplementation(() => record(closes))
  user = setupUserWithFakeTimers()
  render(<TicketBoard />)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const printer = makeTicket({
  id: 'p',
  subject: 'Printer offline',
  email: 'ada@example.com',
  priority: 'low',
  createdAt: '2026-11-03T12:00:00Z',
})
const password = makeTicket({
  id: 'w',
  subject: 'Password reset',
  email: 'kofi@example.com',
  priority: 'high',
  createdAt: '2026-11-02T12:00:00Z',
})
const invoice = makeTicket({
  id: 'i',
  subject: 'Invoice address',
  email: 'mina@example.com',
  status: 'closed',
  createdAt: '2026-11-01T12:00:00Z',
})

const search = () => screen.getByRole('searchbox', { name: 'Search tickets' })
const chooseStatus = (value: string) =>
  user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), value)
const chooseSort = (value: string) =>
  user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), value)
const retry = () => screen.queryByRole('button', { name: 'Try again' })
const row = (subject: string) =>
  screen.getByRole('heading', { level: 3, name: subject }).closest('li')!
const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
const summary = () =>
  // The form has its own status message, so look inside the tickets section.
  within(screen.getByRole('region', { name: 'Tickets' })).getByRole('status')

/** Checks the message, the rows and the busy state together. */
function expectList(message: string, expected: string[]) {
  expect(summary()).toHaveTextContent(message)
  expect(subjects()).toEqual(expected)
  expect(screen.getByRole('list')).toHaveAttribute(
    'aria-busy',
    String(message === 'Loading tickets…'),
  )
  expect(screen.queryByText('Could not load tickets.')).not.toBeInTheDocument()
  expect(retry()).not.toBeInTheDocument()
}

function expectLoadFailure() {
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')
  expect(retry()).toBeInTheDocument()
  expect(screen.queryByRole('list')).not.toBeInTheDocument()
  expect(screen.queryByText('Loading tickets…')).not.toBeInTheDocument()
}

async function closeFromRow(subject: string) {
  await user.click(screen.getByRole('button', { name: `Close ticket: ${subject}` }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

async function submitNewTicket() {
  await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Screen flickers')
  await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'a@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
}

const flicker = makeTicket({
  id: 'f',
  subject: 'Screen flickers',
  createdAt: '2026-12-01T12:00:00Z',
})

describe('loading, searching and filtering', () => {
  it('loads open tickets when the page opens', async () => {
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('open')
    expectList('Loading tickets…', [])

    await loads[0].resolve([password, printer])
    expectList('2 tickets', ['Printer offline', 'Password reset'])

    await advance(1000)
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it('changes status through open, closed and all, keeping old rows while loading', async () => {
    await loads[0].resolve([printer])
    expectList('1 ticket', ['Printer offline'])

    await chooseStatus('closed')
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'closed' })
    expectList('Loading tickets…', ['Printer offline'])
    await loads[1].resolve([])
    expectList('No tickets found.', [])

    await chooseStatus('all')
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'all' })
    expectList('Loading tickets…', [])
    await loads[2].resolve([printer, invoice])
    expectList('2 tickets', ['Printer offline', 'Invoice address'])
  })

  it('sends one trimmed search after a 300 ms pause, and keeps it across a status change', async () => {
    await loads[0].resolve([password, printer])

    await user.type(search(), '  pass')
    await advance(299)
    expect(fetchTickets).toHaveBeenCalledTimes(1)
    await user.type(search(), 'word  ')
    await advance(299)
    expect(fetchTickets).toHaveBeenCalledTimes(1)
    expectList('2 tickets', ['Printer offline', 'Password reset'])

    await advance(1)
    expect(fetchTickets).toHaveBeenCalledTimes(2)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'password', status: 'open' })
    expectList('Loading tickets…', ['Printer offline', 'Password reset'])
    await loads[1].resolve([password])
    expectList('1 ticket', ['Password reset'])

    await chooseStatus('all')
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'password', status: 'all' })
    await loads[2].resolve([password])

    await user.clear(search())
    await advance(300)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'all' })
    expect(fetchTickets).toHaveBeenCalledTimes(4)
  })

  it('sends nothing for spaces only', async () => {
    await loads[0].resolve([printer])

    await user.type(search(), '   ')
    await advance(1000)

    expect(fetchTickets).toHaveBeenCalledOnce()
    expectList('1 ticket', ['Printer offline'])
  })

  it('ignores responses to earlier requests, whether they succeed or fail', async () => {
    await chooseStatus('closed')
    await chooseStatus('all')

    await loads[1].resolve([invoice])
    expectList('Loading tickets…', [])
    await loads[2].resolve([password])
    expectList('1 ticket', ['Password reset'])
    await loads[0].reject()
    expectList('1 ticket', ['Password reset'])
  })

  it('recovers from a failed load, including a retry that fails again', async () => {
    await loads[0].reject()
    expectLoadFailure()

    await user.click(retry()!)
    expectList('Loading tickets…', [])
    await loads[1].reject()
    expectLoadFailure()

    await user.click(retry()!)
    await loads[2].resolve([printer])
    expectList('1 ticket', ['Printer offline'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('leaves the failed state when the filter changes', async () => {
    await loads[0].reject()

    await chooseStatus('all')
    expectList('Loading tickets…', [])
    await loads[1].resolve([printer])
    expectList('1 ticket', ['Printer offline'])
  })
})

describe('sorting and expanding', () => {
  it('keeps rows expanded through sorting, reloading and sorting again', async () => {
    await loads[0].resolve([password, printer])
    await user.click(screen.getByRole('button', { name: 'Show details: Password reset' }))

    const expectOnlyPasswordExpanded = () => {
      expect(within(row('Password reset')).getByText('kofi@example.com')).toBeInTheDocument()
      expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
    }

    await chooseSort('priority')
    expectList('2 tickets', ['Password reset', 'Printer offline'])
    expectOnlyPasswordExpanded()
    expect(fetchTickets).toHaveBeenCalledOnce()

    await chooseStatus('all')
    await loads[1].resolve([printer, invoice, password])
    expectList('3 tickets', ['Password reset', 'Invoice address', 'Printer offline'])
    expectOnlyPasswordExpanded()

    await chooseSort('newest')
    expectList('3 tickets', ['Printer offline', 'Password reset', 'Invoice address'])
    expectOnlyPasswordExpanded()
  })

  knownBug('BUG: rows stay expanded through a failed reload and retry', async () => {
    await loads[0].resolve([printer])
    await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))

    await chooseStatus('all')
    await loads[1].reject()
    await user.click(retry()!)
    await loads[2].resolve([printer])

    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
  })
})

describe('creating tickets', () => {
  it('reloads with the current search, filter and sort, only after success', async () => {
    await loads[0].resolve([printer])
    await chooseStatus('all')
    await loads[1].resolve([printer])
    await user.type(search(), 'r')
    await advance(300)
    await loads[2].resolve([printer])
    await chooseSort('priority')

    await submitNewTicket()
    expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled()
    expect(fetchTickets).toHaveBeenCalledTimes(3)
    expectList('1 ticket', ['Printer offline'])

    await creates[0].resolve(flicker)
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledTimes(4)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'r', status: 'all' })
    expectList('Loading tickets…', ['Printer offline'])

    await loads[3].resolve([flicker, printer])
    expectList('2 tickets', ['Screen flickers', 'Printer offline'])
    expect(search()).toHaveValue('r')
    expect(screen.getByRole('combobox', { name: 'Sort by' })).toHaveValue('priority')
  })

  it('does not reload after a failed creation', async () => {
    await loads[0].resolve([printer])
    await submitNewTicket()
    await creates[0].reject()

    expect(screen.getByText('Could not create the ticket. Try again.')).toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledOnce()
    expectList('1 ticket', ['Printer offline'])
  })

  it('reports a failed reload separately from the successful creation', async () => {
    await loads[0].resolve([printer])
    await submitNewTicket()
    await creates[0].resolve(flicker)
    await loads[1].reject()

    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expectLoadFailure()

    await user.click(retry()!)
    await loads[2].resolve([flicker, printer])
    expectList('2 tickets', ['Screen flickers', 'Printer offline'])
    expect(createTicket).toHaveBeenCalledOnce()
  })
})

describe('closing tickets', () => {
  beforeEach(async () => {
    await loads[0].resolve([password, printer])
  })

  it('closes optimistically without reloading, and stays closed after sorting', async () => {
    await closeFromRow('Printer offline')

    expect(within(row('Printer offline')).getByText('Closed')).toBeInTheDocument()
    expect(within(row('Password reset')).queryByText('Closed')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Printer offline' })).toHaveFocus()
    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('p')

    await chooseSort('priority')
    expect(within(row('Printer offline')).getByText('Closed')).toBeInTheDocument()

    await closes[0].resolve()
    expect(within(row('Printer offline')).getByText('Closed')).toBeInTheDocument()
    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  it('tracks two closes separately when one fails and one succeeds', async () => {
    await closeFromRow('Printer offline')
    await closeFromRow('Password reset')

    await closes[0].reject()
    expect(within(row('Printer offline')).getByRole('alert')).toHaveTextContent(
      'Could not close this ticket.',
    )
    expect(within(row('Printer offline')).queryByText('Closed')).not.toBeInTheDocument()
    expect(within(row('Password reset')).getByText('Closed')).toBeInTheDocument()

    await closes[1].resolve()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(within(row('Password reset')).getByText('Closed')).toBeInTheDocument()

    await chooseSort('priority')
    expect(within(row('Printer offline')).getByRole('alert')).toBeInTheDocument()
  })

  knownBug(
    'BUG: stays closed when a reload already under way answers with old data (requirement 11)',
    async () => {
      await submitNewTicket()
      await creates[0].resolve(flicker)
      await closeFromRow('Printer offline')

      // The server answered the reload before it processed the close.
      await loads[1].resolve([flicker, password, printer])
      await closes[0].resolve()

      expect(within(row('Printer offline')).getByText('Closed')).toBeInTheDocument()
    },
  )

  knownBug(
    'BUG: still reports a failed close after the filter has changed (requirement 12)',
    async () => {
      await closeFromRow('Printer offline')
      await chooseStatus('closed')
      await loads[1].resolve([invoice])

      await closes[0].reject()

      expect(screen.getByText('Could not close this ticket.')).toBeInTheDocument()
    },
  )
})

describe('other expectations', () => {
  knownBug(
    'BUG: says it is loading after switching filter and straight back (requirement 4)',
    async () => {
      await loads[0].resolve([printer])

      await chooseStatus('closed')
      await chooseStatus('open')

      expect(fetchTickets).toHaveBeenCalledTimes(3)
      expectList('Loading tickets…', ['Printer offline'])
    },
  )

  knownBug(
    'BUG: does not show an old load failure while a new request runs (requirement 4)',
    async () => {
      await loads[0].reject()

      await chooseStatus('closed')
      await chooseStatus('open')

      expect(fetchTickets).toHaveBeenCalledTimes(3)
      expect(screen.queryByText('Could not load tickets.')).not.toBeInTheDocument()
    },
  )

  knownBug('BUG: a trailing space counts as still typing (requirement 2)', async () => {
    await user.type(search(), 'pass')
    await advance(200)
    await user.type(search(), ' ')
    await advance(100)

    expect(fetchTickets).toHaveBeenCalledOnce()
  })

  knownBug('BUG: keyboard focus is not lost when retrying a failed load', async () => {
    await loads[0].reject()

    await user.click(retry()!)
    await loads[1].resolve([printer])

    expect(document.body).not.toHaveFocus()
  })
})
