import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from './api'
import { TicketBoard } from './components/TicketBoard'
import { validateTicket } from './lib/validateTicket'

// Each test says what the app should do. The app gets all of them wrong, so every test should fail.
vi.mock('./api')

const printer: Ticket = {
  id: '1',
  subject: 'Printer offline',
  email: 'ada@example.com',
  priority: 'low',
  status: 'open',
  createdAt: '2026-11-03T02:00:00Z',
}
const password: Ticket = { ...printer, id: '2', subject: 'Password reset' }

// A request that finishes only when the test says so.
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

async function openBoard(user = userEvent.setup()) {
  render(<TicketBoard />)
  await screen.findByText('2 tickets')
  return user
}

type User = Awaited<ReturnType<typeof openBoard>>

async function closePrinterTicket(user: User) {
  await user.click(screen.getByRole('button', { name: 'Close ticket: Printer offline' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchTickets).mockResolvedValue([printer, password])
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('1: a closed ticket stays closed when an older list response arrives', async () => {
  const user = await openBoard()
  const list = pending<Ticket[]>()
  vi.mocked(fetchTickets).mockReturnValue(list.promise)
  vi.mocked(closeTicket).mockResolvedValue()

  await user.selectOptions(screen.getByLabelText('Status'), 'all')
  await closePrinterTicket(user)
  await act(async () => list.resolve([printer, password]))

  expect(screen.queryByRole('button', { name: 'Close ticket: Printer offline' })).toBeNull()
})

test('2: the page says it is loading after the filter is switched away and back', async () => {
  const user = await openBoard()
  vi.mocked(fetchTickets).mockReturnValue(pending<Ticket[]>().promise)

  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  await user.selectOptions(screen.getByLabelText('Status'), 'open')

  expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
})

test('3: a malformed email address is rejected', () => {
  const errors = validateTicket({ subject: 'Broken chair', email: 'ada@example..com', priority: 'low' })

  expect(errors.email).toBeDefined()
})

test("4: Escape closes the dialog after a click on the dialog's text", async () => {
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Close ticket: Printer offline' }))
  await user.click(screen.getByRole('heading', { name: 'Close this ticket?' }))
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('dialog')).toBeNull()
})

test('5: typing a space restarts the 300 ms wait before a search', async () => {
  vi.useFakeTimers()
  // Testing Library only advances fake timers when it finds a global named jest.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  const user = await openBoard(
    userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }),
  )

  await user.type(screen.getByLabelText('Search tickets'), 'reset')
  await act(() => vi.advanceTimersByTimeAsync(200))
  await user.type(screen.getByLabelText('Search tickets'), ' ')
  await act(() => vi.advanceTimersByTimeAsync(200))

  expect(fetchTickets).toHaveBeenCalledTimes(1)
})

test('6: text typed while a ticket is saving is kept', async () => {
  const user = await openBoard()
  const save = pending<Ticket>()
  vi.mocked(createTicket).mockReturnValue(save.promise)

  await user.type(screen.getByLabelText('Subject'), 'Broken chair')
  await user.type(screen.getByLabelText('Customer email'), 'ada@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
  await user.clear(screen.getByLabelText('Subject'))
  await user.type(screen.getByLabelText('Subject'), 'Second ticket')
  await act(async () => save.resolve({ ...printer, id: '3', subject: 'Broken chair' }))

  expect(screen.getByLabelText('Subject')).toHaveValue('Second ticket')
})

test("7: the created date is the date in the user's time zone", async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles')
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))

  // 02:00 UTC on 3 November is still 2 November in Los Angeles.
  expect(screen.queryByText('2026-11-03')).toBeNull()
})

test('8: three emoji are too short for a subject', () => {
  const errors = validateTicket({ subject: '👍👍👍', email: 'ada@example.com', priority: 'low' })

  expect(errors.subject).toBeDefined()
})

test('9: a failed close is reported after the filter has changed', async () => {
  const user = await openBoard()
  const close = pending<void>()
  vi.mocked(closeTicket).mockReturnValue(close.promise)

  await closePrinterTicket(user)
  vi.mocked(fetchTickets).mockResolvedValue([])
  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  await screen.findByText('No tickets found.')
  await act(async () => close.reject(new Error('offline')))

  expect(screen.queryByRole('alert')).toBeInTheDocument()
})

test('10: keyboard focus is kept after "Try again"', async () => {
  vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
  const user = userEvent.setup()
  render(<TicketBoard />)

  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('2 tickets')

  expect(document.body).not.toHaveFocus()
})

test('11: open details stay open after a failed refresh', async () => {
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))
  vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
  await user.selectOptions(screen.getByLabelText('Status'), 'all')
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('2 tickets')

  expect(screen.getByRole('button', { name: 'Hide details: Printer offline' })).toBeInTheDocument()
})
