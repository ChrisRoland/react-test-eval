import { render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restoreTimers, setupFakeTimers, tick } from '../test/timers'

const PRINTER = 'Printer offline on second floor'
const RESET = 'Cannot reset my password'
const INVOICE = 'Invoice shows the wrong address'
const ARRIVES = 'Password email never arrives'

let api: typeof import('../api')
let user: ReturnType<typeof setupFakeTimers>

beforeEach(async () => {
  // Fresh ticket data for every test.
  vi.resetModules()
  // The real in-memory API, wrapped so single calls can be made to fail.
  const actual = await vi.importActual<typeof import('../api')>('../api')
  api = {
    fetchTickets: vi.fn(actual.fetchTickets),
    createTicket: vi.fn(actual.createTicket),
    closeTicket: vi.fn(actual.closeTicket),
  }
  vi.doMock('../api', () => api)
  const { TicketBoard } = await import('./TicketBoard')
  user = setupFakeTimers()
  render(
    <StrictMode>
      <TicketBoard />
    </StrictMode>,
  )
  await tick(300)
})
afterEach(restoreTimers)

const subjects = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const row = (name: string) => screen.getByRole('heading', { name }).closest('li')!
const count = () => within(screen.getByRole('region', { name: 'Tickets' })).getByRole('status')
const searchBox = () => screen.getByLabelText('Search tickets')

async function choose(label: 'Status' | 'Sort by', option: string) {
  await user.selectOptions(screen.getByLabelText(label), option)
}

/** Types in the search box, then waits for the debounce and the request. */
async function search(text: string) {
  await user.clear(searchBox())
  if (text) await user.type(searchBox(), text)
  await tick(300)
  await tick(300)
}

async function close(name: string) {
  await user.click(screen.getByRole('button', { name: `Close ticket: ${name}` }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

/** Creates a ticket and waits for the save. The list refresh is still in flight. */
async function create(subject: string, priority = 'normal') {
  await user.type(screen.getByLabelText('Subject'), subject)
  await user.type(screen.getByLabelText('Customer email'), 'new@example.com')
  await user.selectOptions(screen.getByLabelText('Priority'), priority)
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
  await tick(300)
}

const showDetails = (name: string) =>
  user.click(screen.getByRole('button', { name: `Show details: ${name}` }))

function failLater() {
  return new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no')), 300))
}

describe('TicketBoard', () => {
  it('starts with open tickets, newest first', () => {
    expect(subjects()).toEqual([PRINTER, RESET, INVOICE])
    expect(count()).toHaveTextContent('3 tickets')
  })

  it('keeps the sort order through status and search changes', async () => {
    await choose('Sort by', 'priority')
    expect(subjects()).toEqual([RESET, INVOICE, PRINTER])

    await choose('Status', 'all')
    await tick(300)
    expect(subjects()).toEqual([RESET, INVOICE, ARRIVES, PRINTER])

    await search('password')
    expect(subjects()).toEqual([RESET, ARRIVES])
    expect(screen.getByLabelText('Sort by')).toHaveValue('priority')
  })

  it('combines search with status, and clearing search keeps the status', async () => {
    await choose('Status', 'closed')
    await search('  PASSWORD  ')
    expect(subjects()).toEqual([ARRIVES])
    expect(count()).toHaveTextContent('1 ticket')

    await search('printer')
    expect(count()).toHaveTextContent('No tickets found.')

    await search('')
    expect(subjects()).toEqual([ARRIVES])
    expect(screen.getByLabelText('Status')).toHaveValue('closed')
  })

  it('waits for typing to stop before searching', async () => {
    vi.mocked(api.fetchTickets).mockClear()
    await user.type(searchBox(), 'pass')
    await tick(299)
    expect(api.fetchTickets).not.toHaveBeenCalled()
    await tick(1)
    expect(api.fetchTickets).toHaveBeenLastCalledWith({ search: 'pass', status: 'open' })
    expect(count()).toHaveTextContent('Loading tickets…')
  })

  it('shows the latest choice when filters change quickly', async () => {
    await choose('Status', 'closed')
    await choose('Status', 'all')
    await choose('Status', 'open')
    await tick(300)
    expect(subjects()).toEqual([PRINTER, RESET, INVOICE])
  })

  it('keeps details open with the right ticket while re-sorting and adding tickets', async () => {
    await showDetails(INVOICE)
    await choose('Sort by', 'priority')
    await create('Monitor flickers', 'high')
    await tick(300)

    expect(subjects()).toEqual(['Monitor flickers', RESET, INVOICE, PRINTER])
    expect(row(INVOICE)).toHaveTextContent('mina@example.com')
    expect(row(RESET)).not.toHaveTextContent('kofi@example.com')
  })

  it('adds a new ticket without losing the search or filters', async () => {
    await search('password')
    await create('Password reset loops')
    await tick(300)

    expect(subjects()).toEqual(['Password reset loops', RESET])
    expect(searchBox()).toHaveValue('password')
    expect(count()).toHaveTextContent('2 tickets')
  })

  it('leaves a non-matching new ticket hidden until the search is cleared', async () => {
    await search('invoice')
    await create('Monitor flickers')
    await tick(300)
    expect(subjects()).toEqual([INVOICE])

    await search('')
    expect(subjects()[0]).toBe('Monitor flickers')
  })

  it('keeps a half-written ticket while the list is filtered and a ticket is closed', async () => {
    await user.type(screen.getByLabelText('Subject'), 'Half written')
    await search('invoice')
    await close(INVOICE)
    await tick(300)
    expect(screen.getByLabelText('Subject')).toHaveValue('Half written')
  })

  it('keeps a closed ticket closed across filters', async () => {
    await close(RESET)
    await tick(300)
    expect(row(RESET)).toHaveTextContent('Closed')
    expect(screen.getByRole('heading', { name: RESET })).toHaveFocus()

    await choose('Status', 'closed')
    await tick(300)
    expect(subjects()).toEqual([RESET, ARRIVES])

    await choose('Status', 'open')
    await tick(300)
    expect(subjects()).toEqual([PRINTER, INVOICE])
  })

  it('closes a newly created ticket', async () => {
    await create('Monitor flickers')
    await tick(300)
    await close('Monitor flickers')
    await tick(300)

    await choose('Status', 'closed')
    await tick(300)
    expect(subjects()).toEqual(['Monitor flickers', ARRIVES])
  })

  it('rolls back only the ticket whose close failed', async () => {
    vi.mocked(api.closeTicket).mockImplementationOnce(failLater)
    await close(PRINTER)
    await close(RESET)
    await tick(300)

    expect(within(row(PRINTER)).getByRole('alert')).toBeInTheDocument()
    expect(within(row(PRINTER)).getByRole('button', { name: /Close ticket/ })).toBeInTheDocument()
    expect(row(RESET)).toHaveTextContent('Closed')
    expect(within(row(RESET)).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('recovers from a load failure with filters and sort intact', async () => {
    await choose('Sort by', 'priority')
    vi.mocked(api.fetchTickets).mockImplementationOnce(failLater)
    await choose('Status', 'all')
    await tick(300)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')
    expect(subjects()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await tick(300)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('all')
    expect(screen.getByLabelText('Sort by')).toHaveValue('priority')
    expect(subjects()).toHaveLength(4)
  })

  // BUG: a list request sent before the close returns old data and overwrites it.
  it.fails('BUG: stays closed when the list was still refreshing', async () => {
    await choose('Status', 'all') // request in flight
    await tick(100)
    await close(RESET)
    await tick(600) // both requests finish

    expect(row(RESET)).toHaveTextContent('Closed')
  })

  it.fails('BUG: stays closed when closed just after creating a ticket', async () => {
    await create('Monitor flickers') // saved, list refresh now in flight
    await tick(100)
    await close(RESET)
    await tick(600)

    expect(row(RESET)).toHaveTextContent('Closed')
  })

  // BUG (minor): the error view unmounts every row, discarding what was open.
  it.fails('BUG: keeps details open after a failed refresh and retry', async () => {
    await showDetails(INVOICE)
    vi.mocked(api.fetchTickets).mockImplementationOnce(failLater)
    await create('Monitor flickers')
    await tick(300)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await tick(600)

    expect(row(INVOICE)).toHaveTextContent('mina@example.com')
  })
})
