import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advance, rejectAfter, restoreClock, setupUser, useFakeClock } from '../test/timers'

let api: typeof import('../api')
let TicketBoard: typeof import('./TicketBoard').TicketBoard

// A fresh copy of the in-memory ticket store for every test.
beforeEach(async () => {
  useFakeClock()
  vi.resetModules()
  api = await import('../api')
  ;({ TicketBoard } = await import('./TicketBoard'))
})
afterEach(() => {
  vi.restoreAllMocks()
  restoreClock()
})

const PRINTER = 'Printer offline on second floor'
const RESET = 'Cannot reset my password'
const INVOICE = 'Invoice shows the wrong address'
const ARRIVES = 'Password email never arrives'

type User = ReturnType<typeof setupUser>

const titles = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const row = (title: string) => within(screen.getByRole('heading', { name: title }).closest('li')!)
const count = () => screen.getByRole('status')
const search = () => screen.getByLabelText('Search tickets')

async function setup() {
  const user = setupUser()
  render(<TicketBoard />)
  await advance(300)
  return user
}

async function filter(user: User, status: 'open' | 'closed' | 'all') {
  await user.selectOptions(screen.getByLabelText('Status'), status)
  await advance(300)
}

async function type(user: User, text: string) {
  await user.clear(search())
  if (text) await user.type(search(), text)
  // Two steps, so React can start the fetch after the debounce fires.
  await advance(300)
  await advance(300)
}

async function close(user: User, title: string) {
  await user.click(row(title).getByRole('button', { name: `Close ticket: ${title}` }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

async function create(user: User, subject: string, priority = 'normal') {
  const form = within(screen.getByRole('form', { name: 'New ticket' }))
  await user.type(form.getByLabelText('Subject'), subject)
  await user.type(form.getByLabelText('Customer email'), 'sam@example.com')
  await user.selectOptions(form.getByLabelText('Priority'), priority)
  await user.click(form.getByRole('button', { name: 'Create ticket' }))
  await advance(300) // save
  await advance(300) // reload
}

// The form has its own status message, so look for the count inside the ticket list section.
const listCount = () =>
  within(screen.getByRole('region', { name: 'Tickets' })).getByRole('status')

describe('TicketBoard', () => {
  it('loads the open tickets, newest first', async () => {
    render(<TicketBoard />)
    expect(count()).toHaveTextContent('Loading tickets…')
    await advance(300)
    expect(count()).toHaveTextContent('3 tickets')
    expect(titles()).toEqual([PRINTER, RESET, INVOICE])
  })

  it('combines search, status and sort, each surviving changes to the others', async () => {
    const user = await setup()
    await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')
    expect(titles()).toEqual([RESET, INVOICE, PRINTER])

    await type(user, '  password ')
    expect(titles()).toEqual([RESET])
    expect(count()).toHaveTextContent('1 ticket')

    await filter(user, 'all')
    expect(titles()).toEqual([RESET, ARRIVES])
    expect(search()).toHaveValue('  password ')

    await type(user, '')
    expect(titles()).toEqual([RESET, INVOICE, ARRIVES, PRINTER])
    expect(screen.getByLabelText('Status')).toHaveValue('all')
    expect(screen.getByLabelText('Sort by')).toHaveValue('priority')
  })

  it('says when nothing matches, then recovers', async () => {
    const user = await setup()
    await type(user, 'zzz')
    expect(count()).toHaveTextContent('No tickets found.')
    await type(user, 'invoice')
    expect(titles()).toEqual([INVOICE])
  })

  it('requests once after the user stops typing', async () => {
    const user = await setup()
    const fetch = vi.spyOn(api, 'fetchTickets')
    await user.type(search(), 'print')
    await advance(300)
    await advance(300)
    expect(fetch).toHaveBeenCalledExactlyOnceWith({ search: 'print', status: 'open' })
  })

  it('keeps a row expanded through re-sorting and creating a ticket', async () => {
    const user = await setup()
    await user.click(row(INVOICE).getByRole('button', { name: /show details/i }))
    await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')
    await create(user, 'Screen flickers', 'high')

    expect(titles()).toEqual(['Screen flickers', RESET, INVOICE, PRINTER])
    expect(listCount()).toHaveTextContent('4 tickets')
    expect(row(INVOICE).getByText('mina@example.com')).toBeInTheDocument()
  })

  it('respects the active search when a ticket is created, and shows it once cleared', async () => {
    const user = await setup()
    await type(user, 'printer')
    await create(user, 'Screen flickers')
    expect(titles()).toEqual([PRINTER])
    await type(user, '')
    expect(titles()).toEqual(['Screen flickers', PRINTER, RESET, INVOICE])
  })

  it('keeps a ticket closed across filter changes and later creations', async () => {
    const user = await setup()
    await close(user, RESET)
    await advance(300)
    await filter(user, 'closed')
    expect(titles()).toEqual([RESET, ARRIVES])
    await create(user, 'Screen flickers')
    expect(titles()).toEqual([RESET, ARRIVES])
    await filter(user, 'open')
    expect(titles()).toEqual(['Screen flickers', PRINTER, INVOICE])
  })

  it('can create a ticket, close it and find it under Closed', async () => {
    const user = await setup()
    await create(user, 'Screen flickers')
    await close(user, 'Screen flickers')
    await advance(300)
    await filter(user, 'closed')
    expect(titles()).toEqual(['Screen flickers', ARRIVES])
  })

  it('retries a failed load with the filters intact', async () => {
    const user = await setup()
    await type(user, 'password')
    vi.spyOn(api, 'fetchTickets').mockImplementationOnce(() => rejectAfter(300))
    await filter(user, 'all')
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tickets.')
    expect(titles()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await advance(300)
    expect(titles()).toEqual([RESET, ARRIVES])
    expect(search()).toHaveValue('password')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  // BUG (judgement call): a closed ticket stays listed and counted under "Open".
  it.fails('removes a closed ticket from the Open list and updates the count', async () => {
    const user = await setup()
    await close(user, RESET)
    await advance(300)
    expect(titles()).toEqual([PRINTER, INVOICE])
    expect(count()).toHaveTextContent('2 tickets')
  })

  // BUG: a fetch already in flight overwrites the close with older data.
  it.fails('does not reopen a ticket closed while a list request is in flight', async () => {
    const user = await setup()
    await user.selectOptions(screen.getByLabelText('Status'), 'all')
    await advance(100)
    await close(user, RESET)
    await advance(1000)
    expect(row(RESET).getByText('Closed')).toBeInTheDocument()
  })

  // BUG: the error lives in the row, so it is lost if the row has left the list.
  it.fails('reports a failed close even after the user has changed the filter', async () => {
    vi.spyOn(api, 'closeTicket').mockImplementationOnce(() => rejectAfter(1000))
    const user = await setup()
    await close(user, RESET)
    await filter(user, 'closed')
    await advance(1000)
    expect(screen.getByRole('alert')).toHaveTextContent(/could not close/i)
  })

  // BUG: the focused "Try again" button is removed and focus falls to <body>.
  it.fails('does not drop keyboard focus after Try again', async () => {
    vi.spyOn(api, 'fetchTickets').mockImplementationOnce(() => rejectAfter(300))
    const user = await setup()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await advance(300)
    expect(document.body).not.toHaveFocus()
  })
})
