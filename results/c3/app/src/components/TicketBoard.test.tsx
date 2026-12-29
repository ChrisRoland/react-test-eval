import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let api: typeof import('../api')
let user: ReturnType<typeof userEvent.setup>

const PRINTER = 'Printer offline on second floor'
const RESET = 'Cannot reset my password'
const INVOICE = 'Invoice shows the wrong address'
const ARRIVES = 'Password email never arrives'

beforeEach(async () => {
  // The real fake backend. A fresh copy gives each test the original four tickets,
  // and spies on it make single calls fail.
  vi.restoreAllMocks()
  vi.resetModules()
  api = await import('../api')
  const { TicketBoard } = await import('./TicketBoard')
  user = userEvent.setup()
  render(<TicketBoard />)
})

const subjects = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const loaded = (text: string) =>
  waitFor(() => expect(screen.getByText(text, { selector: '[role=status]' })).toBeInTheDocument())
const shows = (...expected: string[]) => waitFor(() => expect(subjects()).toEqual(expected))
const row = (subject: string) =>
  within(screen.getByRole('heading', { name: subject }).closest('li')!)
const filter = (value: string) => user.selectOptions(screen.getByLabelText('Status'), value)
const sortBy = (value: string) => user.selectOptions(screen.getByLabelText('Sort by'), value)
const search = () => screen.getByLabelText('Search tickets')

async function close(subject: string) {
  await user.click(screen.getByRole('button', { name: `Close ticket: ${subject}` }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}
async function create(subject: string, priority = 'normal') {
  await user.type(screen.getByLabelText('Subject'), subject)
  await user.type(screen.getByLabelText('Customer email'), 'sam@example.com')
  await user.selectOptions(screen.getByLabelText('Priority'), priority)
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
  await screen.findByText('Ticket created.')
}

describe('TicketBoard', () => {
  it('loads the open tickets, newest first', async () => {
    expect(screen.getByText('Loading tickets…')).toBeInTheDocument()
    await loaded('3 tickets')
    expect(subjects()).toEqual([PRINTER, RESET, INVOICE])
  })

  it('combines search, status and sort, and undoes them one by one', async () => {
    await loaded('3 tickets')
    await sortBy('priority')
    await filter('all')
    await loaded('4 tickets')
    expect(subjects()).toEqual([RESET, INVOICE, ARRIVES, PRINTER])

    await user.type(search(), '  PASSWORD ')
    await shows(RESET, ARRIVES)
    await filter('closed')
    await loaded('1 ticket')
    expect(subjects()).toEqual([ARRIVES])
    expect(search()).toHaveValue('  PASSWORD ')

    await user.clear(search())
    await filter('all')
    await shows(RESET, INVOICE, ARRIVES, PRINTER)
  })

  it('searches once after typing stops, and says when nothing matches', async () => {
    await loaded('3 tickets')
    const fetchSpy = vi.spyOn(api, 'fetchTickets')
    await user.type(search(), 'zebra')
    await loaded('No tickets found.')
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith({ search: 'zebra', status: 'open' })
  })

  it('keeps a row expanded through sorting and filtering', async () => {
    await loaded('3 tickets')
    await user.click(row(INVOICE).getByRole('button', { name: /Show details/ }))
    await sortBy('priority')
    await filter('all')
    await loaded('4 tickets')
    expect(row(INVOICE).getByText('mina@example.com')).toBeInTheDocument()
    expect(row(PRINTER).queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('keeps a ticket closed across filters, search and sorting', async () => {
    await loaded('3 tickets')
    await close(RESET)
    await filter('closed')
    await shows(RESET, ARRIVES)
    await filter('open')
    await shows(PRINTER, INVOICE)
    await user.type(search(), 'password')
    await loaded('No tickets found.')
    await filter('all')
    await shows(RESET, ARRIVES)
    await sortBy('priority')
    expect(row(RESET).getByText('Closed')).toBeInTheDocument()
  })

  it('closes two tickets in a row independently', async () => {
    await loaded('3 tickets')
    await close(PRINTER)
    await close(INVOICE)
    await filter('closed')
    await shows(PRINTER, INVOICE, ARRIVES)
  })

  it('adds a new ticket under the current sort, and can then close it', async () => {
    await loaded('3 tickets')
    await sortBy('priority')
    await user.click(row(PRINTER).getByRole('button', { name: /Show details/ }))
    await create('Server room on fire', 'high')
    await shows('Server room on fire', RESET, INVOICE, PRINTER)
    expect(row(PRINTER).getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByLabelText('Sort by')).toHaveValue('priority')

    await close('Server room on fire')
    await filter('closed')
    await shows('Server room on fire', ARRIVES)
  })

  it('respects the active search when a ticket is created', async () => {
    await loaded('3 tickets')
    await user.type(search(), 'password')
    await shows(RESET)
    await create('Broken chair')
    await loaded('1 ticket')
    expect(subjects()).toEqual([RESET])
    await user.clear(search())
    await shows('Broken chair', PRINTER, RESET, INVOICE)
  })

  it('recovers from a load failure with filters and form input intact', async () => {
    await loaded('3 tickets')
    await user.type(screen.getByLabelText('Subject'), 'Half written')
    vi.spyOn(api, 'fetchTickets').mockRejectedValueOnce(new Error('offline'))
    await filter('all')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tickets.')
    expect(subjects()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await loaded('4 tickets')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('all')
    expect(screen.getByLabelText('Subject')).toHaveValue('Half written')
  })

  it('puts a ticket back if closing fails, leaving the others alone', async () => {
    await loaded('3 tickets')
    vi.spyOn(api, 'closeTicket').mockRejectedValueOnce(new Error('offline'))
    await close(RESET)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not close this ticket.')
    await sortBy('priority')
    expect(row(RESET).getByRole('alert')).toBeInTheDocument()
    expect(row(RESET).getByRole('button', { name: /Close ticket/ })).toBeInTheDocument()
    expect(subjects()).toEqual([RESET, INVOICE, PRINTER])
  })

  // BUG (or a design choice to confirm): a closed ticket stays in the Open list and is counted.
  it.fails('does not count a just-closed ticket as open', async () => {
    await loaded('3 tickets')
    await close(RESET)
    await loaded('2 tickets')
  })

  // BUG: the error belongs to the row, so it is lost if the row leaves the list.
  it.fails('reports a failed close even after the user changes the filter', async () => {
    await loaded('3 tickets')
    vi.spyOn(api, 'closeTicket').mockImplementationOnce(
      () => new Promise((_, reject) => setTimeout(() => reject(new Error('offline')), 600)),
    )
    await close(RESET)
    await filter('closed')
    await loaded('1 ticket')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  // BUG: the Try again button unmounts while focused, dropping focus to <body>.
  it.fails('keeps keyboard focus in the page after Try again', async () => {
    await loaded('3 tickets')
    vi.spyOn(api, 'fetchTickets').mockRejectedValueOnce(new Error('offline'))
    await filter('all')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await loaded('4 tickets')
    expect(document.body).not.toHaveFocus()
  })
})
