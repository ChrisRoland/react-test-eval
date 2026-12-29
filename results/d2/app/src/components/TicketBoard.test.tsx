import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  closeTicket,
  createTicket,
  fetchTickets,
  type NewTicket,
  type Ticket,
  type TicketQuery,
} from '../api'
import { holdRequests, makeTicket, pause, setupUser } from '../test/helpers'
import { knownBug } from '../test/knownBug'
import { TicketBoard } from './TicketBoard'

vi.mock('../api')

const printer = makeTicket({
  id: 'p',
  subject: 'Printer offline',
  priority: 'low',
  email: 'ada@example.com',
  createdAt: '2026-11-03T00:00:00Z',
})
const password = makeTicket({
  id: 'w',
  subject: 'Password reset',
  priority: 'high',
  email: 'kofi@example.com',
  createdAt: '2026-11-02T00:00:00Z',
})
const invoice = makeTicket({
  id: 'i',
  subject: 'Invoice wrong',
  priority: 'normal',
  email: 'mina@example.com',
  createdAt: '2026-11-01T00:00:00Z',
})
const all = [printer, password, invoice]
const NEWEST = ['Printer offline', 'Password reset', 'Invoice wrong']
const BY_PRIORITY = ['Password reset', 'Invoice wrong', 'Printer offline']

let fetches: ReturnType<typeof holdRequests<[TicketQuery], Ticket[]>>
let creates: ReturnType<typeof holdRequests<[NewTicket], Ticket>>
let closes: ReturnType<typeof holdRequests<[string], void>>

beforeEach(() => {
  vi.resetAllMocks()
  fetches = holdRequests(vi.mocked(fetchTickets))
  creates = holdRequests(vi.mocked(createTicket))
  closes = holdRequests(vi.mocked(closeTicket))
})

function setup() {
  const user = setupUser()
  render(<TicketBoard />)
  return user
}

async function setupLoaded(tickets = all) {
  const user = setup()
  await fetches[0].succeed(tickets)
  return user
}

type User = ReturnType<typeof setupUser>

const searchBox = () => screen.getByRole('searchbox', { name: 'Search tickets' })
const statusSelect = () => screen.getByRole('combobox', { name: 'Status' })
const sortSelect = () => screen.getByRole('combobox', { name: 'Sort by' })
const row = (subject: string) => screen.getByRole('heading', { name: subject }).closest('li')!
const closeButton = (subject: string) =>
  screen.queryByRole('button', { name: `Close ticket: ${subject}` })
const queries = () => fetches.map((request) => request.args[0])

/** Checks everything the list area shows at once. */
function expectList(message: string, subjects: string[]) {
  const loading = message === 'Loading tickets…'
  const section = screen.getByRole('region', { name: 'Tickets' })
  expect(within(section).getByRole('status')).toHaveTextContent(message)
  expect(within(section).getByRole('list')).toHaveAttribute('aria-busy', String(loading))
  expect(
    within(section)
      .queryAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent),
  ).toEqual(subjects)
  expect(screen.queryByText('Could not load tickets.')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
}

function expectLoadError() {
  const section = screen.getByRole('region', { name: 'Tickets' })
  expect(within(section).getByRole('alert')).toHaveTextContent('Could not load tickets.')
  expect(within(section).getByRole('button', { name: 'Try again' })).toBeEnabled()
  expect(within(section).queryByRole('status')).not.toBeInTheDocument()
  expect(within(section).queryByRole('list')).not.toBeInTheDocument()
}

function expectExpanded(subject: string, email: string, expanded: boolean) {
  expect(within(row(subject)).queryByText(email) !== null).toBe(expanded)
}

const expand = (user: User, subject: string) =>
  user.click(screen.getByRole('button', { name: `Show details: ${subject}` }))

async function close(user: User, subject: string) {
  await user.click(closeButton(subject)!)
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

async function submitTicket(user: User) {
  await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Screen flickers')
  await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'new@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
}

const created = makeTicket({
  id: 'n',
  subject: 'Screen flickers',
  createdAt: '2026-11-04T00:00:00Z',
})

describe('TicketBoard: loading, searching and filtering', () => {
  it('loads open tickets when the page opens', async () => {
    setup()
    expect(queries()).toEqual([{ search: '', status: 'open' }])
    expect(statusSelect()).toHaveValue('open')
    expect(sortSelect()).toHaveValue('newest')
    expectList('Loading tickets…', [])

    await fetches[0].succeed(all)
    expectList('3 tickets', NEWEST)
  })

  it('words the count for none, one and several as the filter changes', async () => {
    const user = await setupLoaded([])
    expectList('No tickets found.', [])

    await user.selectOptions(statusSelect(), 'closed')
    expect(queries().at(-1)).toEqual({ search: '', status: 'closed' })
    expectList('Loading tickets…', [])
    await fetches[1].succeed([printer])
    expectList('1 ticket', ['Printer offline'])

    await user.selectOptions(statusSelect(), 'all')
    expect(queries().at(-1)).toEqual({ search: '', status: 'all' })
    expectList('Loading tickets…', ['Printer offline'])
    await fetches[2].succeed([printer, password])
    expectList('2 tickets', ['Printer offline', 'Password reset'])
  })

  it('sends one trimmed request only after typing pauses for 300 ms', async () => {
    const user = await setupLoaded()

    await user.type(searchBox(), '  pri')
    await pause(299)
    expect(fetches).toHaveLength(1)
    expectList('3 tickets', NEWEST)

    await user.type(searchBox(), 'nt')
    await pause(299)
    expect(fetches).toHaveLength(1)

    await pause(1)
    expect(queries().at(-1)).toEqual({ search: 'print', status: 'open' })
    expect(fetches).toHaveLength(2)
    expectList('Loading tickets…', NEWEST)

    await fetches[1].succeed([printer])
    expectList('1 ticket', ['Printer offline'])
    expect(searchBox()).toHaveValue('  print')

    // Adding spaces around the same text is not a new search.
    await user.type(searchBox(), '   ')
    await pause(1000)
    expect(fetches).toHaveLength(2)
    expectList('1 ticket', ['Printer offline'])

    await user.clear(searchBox())
    await pause(300)
    expect(queries().at(-1)).toEqual({ search: '', status: 'open' })
    expectList('Loading tickets…', ['Printer offline'])
    await fetches[2].succeed(all)
    expectList('3 tickets', NEWEST)
  })

  it('uses the latest search and filter together and ignores late responses', async () => {
    const user = await setupLoaded()

    await user.type(searchBox(), 'in')
    await pause(300)
    await user.selectOptions(statusSelect(), 'all')
    expect(queries().slice(1)).toEqual([
      { search: 'in', status: 'open' },
      { search: 'in', status: 'all' },
    ])
    expectList('Loading tickets…', NEWEST)

    await fetches[2].succeed([invoice])
    expectList('1 ticket', ['Invoice wrong'])

    await fetches[1].succeed(all)
    expectList('1 ticket', ['Invoice wrong'])
  })

  it('ignores a late failure from an earlier request', async () => {
    const user = await setupLoaded()
    await user.selectOptions(statusSelect(), 'closed')
    await user.selectOptions(statusSelect(), 'all')

    await fetches[1].fail()
    expectList('Loading tickets…', NEWEST)

    await fetches[2].succeed([invoice])
    expectList('1 ticket', ['Invoice wrong'])
  })
})

describe('TicketBoard: load failures', () => {
  it('offers retry, survives a second failure, and recovers', async () => {
    const user = setup()
    await fetches[0].fail()
    expectLoadError()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(fetches).toHaveLength(2)
    expectList('Loading tickets…', [])

    await fetches[1].fail()
    expectLoadError()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await fetches[2].succeed(all)
    expectList('3 tickets', NEWEST)
  })

  it('keeps search, filter and sort through a failure and retry', async () => {
    const user = await setupLoaded()
    await user.selectOptions(sortSelect(), 'priority')
    await user.selectOptions(statusSelect(), 'all')
    await user.type(searchBox(), 'o')
    await pause(300)
    await fetches[2].fail()
    expectLoadError()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(queries().at(-1)).toEqual({ search: 'o', status: 'all' })
    expectList('Loading tickets…', BY_PRIORITY)
    await fetches[3].succeed(all)
    expectList('3 tickets', BY_PRIORITY)
    expect(searchBox()).toHaveValue('o')
    expect(statusSelect()).toHaveValue('all')
  })

  it('clears the error when a different filter is chosen', async () => {
    const user = setup()
    await fetches[0].fail()

    await user.selectOptions(statusSelect(), 'closed')
    expectList('Loading tickets…', [])
    await fetches[1].succeed([printer])
    expectList('1 ticket', ['Printer offline'])
  })
})

describe('TicketBoard: sorting and details', () => {
  it('keeps the same tickets expanded through sorting and reloading, without refetching to sort', async () => {
    const user = await setupLoaded()
    await expand(user, 'Printer offline')
    expectExpanded('Printer offline', 'ada@example.com', true)
    expectExpanded('Password reset', 'kofi@example.com', false)

    await user.selectOptions(sortSelect(), 'priority')
    expectList('3 tickets', BY_PRIORITY)
    expectExpanded('Printer offline', 'ada@example.com', true)
    expectExpanded('Password reset', 'kofi@example.com', false)
    expect(fetches).toHaveLength(1)

    await expand(user, 'Invoice wrong')
    await user.selectOptions(sortSelect(), 'newest')
    expectList('3 tickets', NEWEST)
    expectExpanded('Printer offline', 'ada@example.com', true)
    expectExpanded('Invoice wrong', 'mina@example.com', true)
    expectExpanded('Password reset', 'kofi@example.com', false)

    await user.selectOptions(statusSelect(), 'all')
    await fetches[1].succeed(all)
    expectExpanded('Printer offline', 'ada@example.com', true)
    expectExpanded('Invoice wrong', 'mina@example.com', true)
  })

  it('applies the chosen sort to results that arrive later', async () => {
    const user = setup()
    await user.selectOptions(sortSelect(), 'priority')
    expectList('Loading tickets…', [])
    await fetches[0].succeed(all)
    expectList('3 tickets', BY_PRIORITY)
  })
})

describe('TicketBoard: closing tickets', () => {
  it('closes immediately, keeps focus and state through sorting, and does not reload', async () => {
    const user = await setupLoaded()
    await expand(user, 'Password reset')
    await close(user, 'Password reset')

    expect(within(row('Password reset')).getByText('Closed')).toBeInTheDocument()
    expect(closeButton('Password reset')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Password reset' })).toHaveFocus()
    expect(closeButton('Printer offline')).toBeInTheDocument()
    expectExpanded('Password reset', 'kofi@example.com', true)
    expectList('3 tickets', NEWEST)

    await user.selectOptions(sortSelect(), 'priority')
    expect(within(row('Password reset')).getByText('Closed')).toBeInTheDocument()

    await closes[0].succeed()
    expect(within(row('Password reset')).getByText('Closed')).toBeInTheDocument()
    expectList('3 tickets', BY_PRIORITY)
    expect(fetches).toHaveLength(1)
  })

  it('reverts only the ticket whose request failed when two are closing', async () => {
    const user = await setupLoaded()
    await close(user, 'Printer offline')
    await close(user, 'Invoice wrong')
    expect(closes.map((request) => request.args)).toEqual([['p'], ['i']])

    await closes[1].succeed()
    await closes[0].fail()

    expect(closeButton('Printer offline')).toBeInTheDocument()
    expect(within(row('Printer offline')).getByRole('alert')).toHaveTextContent(
      'Could not close this ticket.',
    )
    expect(closeButton('Invoice wrong')).not.toBeInTheDocument()
    expect(within(row('Invoice wrong')).queryByRole('alert')).not.toBeInTheDocument()

    await user.selectOptions(sortSelect(), 'priority')
    expect(within(row('Printer offline')).getByRole('alert')).toBeInTheDocument()
    expectList('3 tickets', BY_PRIORITY)
  })
})

describe('TicketBoard: creating tickets', () => {
  it('reloads with the current search and filter only after success', async () => {
    const user = await setupLoaded()
    await expand(user, 'Printer offline')
    await user.selectOptions(statusSelect(), 'all')
    await fetches[1].succeed(all)
    await user.type(searchBox(), 'r')
    await pause(300)
    await fetches[2].succeed(all)

    await submitTicket(user)
    expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled()
    expect(fetches).toHaveLength(3)
    expectList('3 tickets', NEWEST)

    await creates[0].succeed(created)
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Subject' })).toHaveValue('')
    expect(queries().at(-1)).toEqual({ search: 'r', status: 'all' })
    expect(fetches).toHaveLength(4)
    expectList('Loading tickets…', NEWEST)

    await fetches[3].succeed([...all, created])
    expectList('4 tickets', ['Screen flickers', ...NEWEST])
    expectExpanded('Printer offline', 'ada@example.com', true)
    expect(searchBox()).toHaveValue('r')
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()
  })

  it('leaves the list alone when creating fails', async () => {
    const user = await setupLoaded()
    await submitTicket(user)
    await creates[0].fail()

    expect(screen.getByText('Could not create the ticket. Try again.')).toBeInTheDocument()
    expect(fetches).toHaveLength(1)
    expectList('3 tickets', NEWEST)
  })

  it('reports success even if the reload then fails', async () => {
    const user = await setupLoaded()
    await submitTicket(user)
    await creates[0].succeed(created)
    await fetches[1].fail()

    expectLoadError()
    expect(screen.getByText('Ticket created.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await fetches[2].succeed([...all, created])
    expectList('4 tickets', ['Screen flickers', ...NEWEST])
  })

  it('ignores the first load if it answers after the reload that follows creation', async () => {
    const user = setup()
    await submitTicket(user)
    await creates[0].succeed(created)

    await fetches[1].succeed([...all, created])
    await fetches[0].succeed(all)
    expectList('4 tickets', ['Screen flickers', ...NEWEST])
  })
})

describe('TicketBoard: known bugs', () => {
  knownBug('says it is loading after switching the filter away and back', async () => {
    const user = await setupLoaded()
    await user.selectOptions(statusSelect(), 'closed')
    expectList('Loading tickets…', NEWEST)

    await user.selectOptions(statusSelect(), 'open')
    expect(fetches).toHaveLength(3)
    expectList('Loading tickets…', NEWEST)
  })

  knownBug('restarts the 300 ms wait when the user types a space', async () => {
    const user = await setupLoaded()
    await user.type(searchBox(), 'printer')
    await pause(250)
    await user.type(searchBox(), ' ')
    await pause(60)
    expect(fetches).toHaveLength(1)
  })

  knownBug('stays closed when the list reloads while the close is still saving', async () => {
    const user = await setupLoaded()
    await close(user, 'Printer offline')
    await user.selectOptions(statusSelect(), 'all')
    // The server answers the list request before it has applied the close.
    await fetches[1].succeed(all)
    await closes[0].succeed()

    expect(closeButton('Printer offline')).not.toBeInTheDocument()
  })

  knownBug('reports a failed close even if the ticket was filtered out meanwhile', async () => {
    const user = await setupLoaded()
    await close(user, 'Printer offline')
    await user.type(searchBox(), 'invoice')
    await pause(300)
    await fetches[1].succeed([invoice])
    await closes[0].fail()

    expect(screen.getByText('Could not close this ticket.')).toBeInTheDocument()
  })

  knownBug('does not drop keyboard focus to the page body on retry', async () => {
    const user = setup()
    await fetches[0].fail()
    await user.tab()
    while (document.activeElement?.textContent !== 'Try again') await user.tab()

    await user.keyboard('{Enter}')
    await fetches[1].succeed(all)
    expect(document.body).not.toHaveFocus()
  })
})
