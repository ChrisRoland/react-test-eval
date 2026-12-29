import { render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket, type TicketQuery } from '../api'
import {
  advance,
  deferred,
  knownBug,
  makeTicket,
  restoreClock,
  setupUser,
  useFakeClock,
  type Deferred,
} from '../test/utils'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')

type Fetch = Deferred<Ticket[]> & { query: TicketQuery }
let fetches: Fetch[]
let closes: Deferred<void>[]
let creates: Deferred<Ticket>[]

function queue<T>(list: Deferred<T>[]) {
  const request = deferred<T>()
  list.push(request)
  return request.promise
}

beforeEach(() => {
  vi.resetAllMocks()
  useFakeClock()
  fetches = []
  closes = []
  creates = []
  vi.mocked(fetchTickets).mockImplementation((query) => {
    const request = { ...deferred<Ticket[]>(), query }
    fetches.push(request)
    return request.promise
  })
  vi.mocked(closeTicket).mockImplementation(() => queue(closes))
  vi.mocked(createTicket).mockImplementation(() => queue(creates))
})

afterEach(() => {
  restoreClock()
})

const printer = makeTicket({
  id: 'p',
  subject: 'Printer offline',
  priority: 'low',
  createdAt: '2026-11-03T00:00:00Z',
})
const password = makeTicket({
  id: 'w',
  subject: 'Password reset',
  priority: 'high',
  createdAt: '2026-11-02T00:00:00Z',
  email: 'kofi@example.com',
})
const invoice = makeTicket({
  id: 'i',
  subject: 'Invoice address',
  priority: 'normal',
  createdAt: '2026-11-01T00:00:00Z',
})
const created = makeTicket({
  id: 'n',
  subject: 'Screen flickers',
  createdAt: '2026-12-01T00:00:00Z',
})
const all = [printer, password, invoice]

function setup() {
  render(<TicketBoard />)
  return setupUser()
}

async function setupLoaded(tickets: Ticket[] = all) {
  const user = setup()
  await fetches[0].resolve(tickets)
  return user
}

type User = ReturnType<typeof setupUser>

const searchBox = () => screen.getByRole('searchbox', { name: 'Search tickets' })
const statusFilter = () => screen.getByRole('combobox', { name: 'Status' })
const sortBy = () => screen.getByRole('combobox', { name: 'Sort by' })
const closeButton = (ticket: Ticket) =>
  screen.queryByRole('button', { name: `Close ticket: ${ticket.subject}` })
const row = (ticket: Ticket) =>
  within(screen.getByRole('heading', { name: ticket.subject }).closest('li')!)
const subjects = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
// The create form has its own messages, so list checks look only in this region.
const results = () => within(screen.getByRole('region', { name: 'Tickets' }))

/** Checks the whole results area: message, rows in order, busy state and errors. */
function expectList(message: string, tickets: Ticket[]) {
  const loading = message === 'Loading tickets…'
  expect(results().getByRole('status')).toHaveTextContent(message)
  expect(subjects()).toEqual(tickets.map((ticket) => ticket.subject))
  expect(results().getByRole('list')).toHaveAttribute('aria-busy', String(loading))
  expect(screen.queryByText('Could not load tickets.')).not.toBeInTheDocument()
}

function expectLoadError() {
  expect(results().getByRole('alert')).toHaveTextContent('Could not load tickets.')
  expect(results().getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(results().queryByRole('status')).not.toBeInTheDocument()
  expect(results().queryByRole('list')).not.toBeInTheDocument()
}

async function close(user: User, ticket: Ticket) {
  await user.click(closeButton(ticket)!)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

async function submitTicket(user: User) {
  await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Screen flickers')
  await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'sam@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
}

describe('loading and counting', () => {
  it('loads open tickets on opening', async () => {
    setup()
    expect(fetches.map((f) => f.query)).toEqual([{ search: '', status: 'open' }])
    expect(statusFilter()).toHaveValue('open')
    expect(sortBy()).toHaveValue('newest')
    expectList('Loading tickets…', [])

    await fetches[0].resolve(all)
    expectList('3 tickets', all)
  })

  it('words the count for none, one and many while keeping old rows during loads', async () => {
    const user = await setupLoaded([])
    expectList('No tickets found.', [])

    await user.selectOptions(statusFilter(), 'closed')
    expect(fetches[1].query).toEqual({ search: '', status: 'closed' })
    expectList('Loading tickets…', [])
    await fetches[1].resolve([printer])
    expectList('1 ticket', [printer])

    await user.selectOptions(statusFilter(), 'all')
    expect(fetches[2].query).toEqual({ search: '', status: 'all' })
    expectList('Loading tickets…', [printer])
    await fetches[2].resolve(all)
    expectList('3 tickets', all)
  })

  it('fails, retries, fails again, then succeeds', async () => {
    const user = setup()
    await fetches[0].reject()
    expectLoadError()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(fetches).toHaveLength(2)
    expectList('Loading tickets…', [])
    await fetches[1].reject()
    expectLoadError()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await fetches[2].resolve(all)
    expectList('3 tickets', all)
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('retries with the current search and filter, and keeps sort order', async () => {
    const user = await setupLoaded()
    await user.selectOptions(sortBy(), 'priority')
    await user.type(searchBox(), 'in')
    await advance(300)
    await fetches[1].reject()
    expectLoadError()
    expect(searchBox()).toHaveValue('in')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(fetches[2].query).toEqual({ search: 'in', status: 'open' })
    await fetches[2].resolve([printer, invoice])
    expectList('2 tickets', [invoice, printer])
  })

  it('leaves the error behind when the filter changes', async () => {
    const user = setup()
    await fetches[0].reject()
    await user.selectOptions(statusFilter(), 'all')
    expectList('Loading tickets…', [])
    await fetches[1].resolve([printer])
    expectList('1 ticket', [printer])
  })
})

describe('search', () => {
  it('waits for a 300 ms pause, then sends one trimmed request', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), '  Pass')
    await advance(299)
    expect(fetches).toHaveLength(1)
    expectList('3 tickets', all)

    await user.type(searchBox(), 'word  ')
    await advance(299)
    expect(fetches).toHaveLength(1)

    await advance(1)
    expect(fetches).toHaveLength(2)
    expect(fetches[1].query).toEqual({ search: 'Password', status: 'open' })
    expectList('Loading tickets…', all)

    await fetches[1].resolve([password])
    expectList('1 ticket', [password])

    await user.type(searchBox(), '   ')
    await advance(300)
    expect(fetches).toHaveLength(2)
    expectList('1 ticket', [password])

    await user.clear(searchBox())
    await advance(300)
    expect(fetches[2].query).toEqual({ search: '', status: 'open' })
    await fetches[2].resolve(all)
    expectList('3 tickets', all)
  })

  it('sends nothing for only spaces, or for text undone within the pause', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), '    ')
    await advance(300)
    await user.type(searchBox(), 'x')
    await advance(100)
    await user.type(searchBox(), '{Backspace}')
    await advance(1000)
    expect(fetches).toHaveLength(1)
    expectList('3 tickets', all)
  })

  it('ignores older responses that arrive late, including failures', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), 'p')
    await advance(300)
    await user.type(searchBox(), 'a')
    await advance(300)
    await user.selectOptions(statusFilter(), 'all')
    expect(fetches[3].query).toEqual({ search: 'pa', status: 'all' })

    await fetches[1].resolve([printer])
    expectList('Loading tickets…', all)
    await fetches[3].resolve([password])
    expectList('1 ticket', [password])
    await fetches[2].reject()
    expectList('1 ticket', [password])
  })

  // BUG (requirement 2): the debounce watches the trimmed text, so typing a space
  // does not restart the pause.
  knownBug('BUG: counts typing a space as typing', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), 'reset')
    await advance(200)
    await user.type(searchBox(), ' ')
    await advance(200)
    expect(fetches).toHaveLength(1)
  })

  // BUG (requirements 3 and 4): see useTickets.test.ts.
  knownBug('BUG: shows loading after switching the filter away and straight back', async () => {
    const user = await setupLoaded()
    await user.selectOptions(statusFilter(), 'closed')
    await user.selectOptions(statusFilter(), 'open')
    expect(fetches).toHaveLength(3)
    expectList('Loading tickets…', all)
  })
})

describe('sorting and details', () => {
  it('keeps the same tickets expanded through sorting, searching and reloading', async () => {
    const user = await setupLoaded()
    await user.click(screen.getByRole('button', { name: 'Show details: Password reset' }))
    const expectOnlyPasswordExpanded = () => {
      expect(row(password).getByText('kofi@example.com')).toBeInTheDocument()
      expect(screen.getAllByRole('term')).toHaveLength(2)
    }
    expectOnlyPasswordExpanded()

    await user.selectOptions(sortBy(), 'priority')
    expectList('3 tickets', [password, invoice, printer])
    expectOnlyPasswordExpanded()

    await user.type(searchBox(), 's')
    await advance(300)
    expectList('Loading tickets…', [password, invoice, printer])
    expectOnlyPasswordExpanded()
    await fetches[1].resolve([printer, password])
    expectList('2 tickets', [password, printer])
    expectOnlyPasswordExpanded()

    await user.selectOptions(sortBy(), 'newest')
    expectList('2 tickets', [printer, password])
    expectOnlyPasswordExpanded()
    expect(fetches).toHaveLength(2)
  })

  it('applies the chosen sort to results that arrive later', async () => {
    const user = setup()
    await user.selectOptions(sortBy(), 'priority')
    expectList('Loading tickets…', [])
    await fetches[0].resolve(all)
    expectList('3 tickets', [password, invoice, printer])
  })
})

describe('closing', () => {
  it('closes one ticket without reloading or disturbing the others', async () => {
    const user = await setupLoaded()
    await user.click(closeButton(password)!)
    expect(closeTicket).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(closeButton(password)).toHaveFocus()
    expectList('3 tickets', all)

    await close(user, password)
    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('w')
    expect(row(password).getByText('Closed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: password.subject })).toHaveFocus()

    await user.selectOptions(sortBy(), 'priority')
    expect(row(password).getByText('Closed')).toBeInTheDocument()

    await closes[0].resolve()
    expectList('3 tickets', [password, invoice, printer])
    expect(closeButton(password)).not.toBeInTheDocument()
    expect(closeButton(printer)).toBeInTheDocument()
    expect(closeButton(invoice)).toBeInTheDocument()
    expect(fetches).toHaveLength(1)
  })

  it('handles two closes at once where only one fails', async () => {
    const user = await setupLoaded()
    await close(user, printer)
    await close(user, invoice)
    await closes[1].resolve()
    await closes[0].reject()

    expect(closeButton(printer)).toBeInTheDocument()
    expect(row(printer).getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(row(invoice).getByText('Closed')).toBeInTheDocument()
    expect(row(invoice).queryByRole('alert')).not.toBeInTheDocument()
    expectList('3 tickets', all)

    await user.selectOptions(sortBy(), 'priority')
    expect(row(printer).getByRole('alert')).toBeInTheDocument()

    await close(user, printer)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await closes[2].resolve()
    expect(row(printer).getByText('Closed')).toBeInTheDocument()
  })

  // BUG (requirement 11): a list request already running overwrites the closed state.
  knownBug('BUG: keeps a ticket closed when an older list response arrives', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), 'p')
    await advance(300)
    await close(user, printer)
    await closes[0].resolve()
    // This response was requested before the close, so it still says "open".
    await fetches[1].resolve([printer, password])
    expect(row(printer).getByText('Closed')).toBeInTheDocument()
  })

  // BUG (requirement 12): the message lives in the row, which a filter change removes.
  knownBug('BUG: reports a failed close even if the ticket was filtered out meanwhile', async () => {
    const user = await setupLoaded()
    await close(user, printer)
    await user.selectOptions(statusFilter(), 'closed')
    await fetches[1].resolve([])
    await closes[0].reject()
    await user.selectOptions(statusFilter(), 'open')
    await fetches[2].resolve(all)
    expect(screen.getByText('Could not close this ticket.')).toBeInTheDocument()
  })
})

describe('creating', () => {
  it('reloads only after success, keeping filter, search, sort and expanded rows', async () => {
    const user = await setupLoaded()
    await user.selectOptions(statusFilter(), 'all')
    await fetches[1].resolve(all)
    await user.type(searchBox(), 'e')
    await advance(300)
    await fetches[2].resolve(all)
    await user.selectOptions(sortBy(), 'priority')
    await user.click(screen.getByRole('button', { name: 'Show details: Password reset' }))

    await submitTicket(user)
    expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled()
    expect(fetches).toHaveLength(3)
    expectList('3 tickets', [password, invoice, printer])

    await creates[0].resolve(created)
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Subject' })).toHaveValue('')
    expect(fetches).toHaveLength(4)
    expect(fetches[3].query).toEqual({ search: 'e', status: 'all' })
    expectList('Loading tickets…', [password, invoice, printer])

    await fetches[3].resolve([created, ...all])
    expectList('4 tickets', [password, created, invoice, printer])
    expect(row(password).getByText('kofi@example.com')).toBeInTheDocument()
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
  })

  it('does not reload or touch the list when creating fails', async () => {
    const user = await setupLoaded()
    await submitTicket(user)
    await creates[0].reject()
    expect(screen.getByText('Could not create the ticket. Try again.')).toBeInTheDocument()
    expect(fetches).toHaveLength(1)
    expectList('3 tickets', all)
  })

  it('keeps the success message when the reload fails, and recovers', async () => {
    const user = await setupLoaded()
    await submitTicket(user)
    await creates[0].resolve(created)
    await fetches[1].reject()
    expectLoadError()
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await fetches[2].resolve([created, ...all])
    expectList('4 tickets', [created, ...all])
  })

  it('ignores the first load if it answers after the post-create reload', async () => {
    const user = setup()
    await submitTicket(user)
    await creates[0].resolve(created)
    await fetches[1].resolve([created])
    await fetches[0].resolve([])
    expectList('1 ticket', [created])
  })
})

describe('under StrictMode, as the app runs', () => {
  it('loads, cancels a close with focus restored, then closes', async () => {
    render(<TicketBoard />, { wrapper: StrictMode })
    const user = setupUser()
    for (const request of fetches) await request.resolve(all)
    expectList('3 tickets', all)

    await user.click(closeButton(printer)!)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(closeButton(printer)).toHaveFocus()

    await close(user, printer)
    expect(screen.getByRole('heading', { name: printer.subject })).toHaveFocus()
    expect(closeTicket).toHaveBeenCalledTimes(1)
  })
})
