import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from './api'
import { TicketBoard } from './components/TicketBoard'

vi.mock('./api')

const printer: Ticket = {
  id: 't1',
  subject: 'Printer offline',
  email: 'ada@example.com',
  priority: 'low',
  status: 'open',
  createdAt: '2026-11-03T09:00:00Z',
}
const password: Ticket = {
  id: 't2',
  subject: 'Password reset',
  email: 'kofi@example.com',
  priority: 'high',
  status: 'open',
  createdAt: '2026-11-02T09:00:00Z',
}
const invoice: Ticket = {
  id: 't3',
  subject: 'Wrong invoice',
  email: 'mina@example.com',
  priority: 'normal',
  status: 'open',
  createdAt: '2026-11-01T09:00:00Z',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

function subjects() {
  return screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
}

function row(subject: string) {
  return screen.getByRole('heading', { name: subject }).closest('li')!
}

async function renderBoard() {
  const user = userEvent.setup()
  render(<TicketBoard />)
  await screen.findByText('3 tickets')
  return user
}

async function openDialog(user: ReturnType<typeof userEvent.setup>, subject: string) {
  await user.click(screen.getByRole('button', { name: `Close ticket: ${subject}` }))
  return screen.getByRole('dialog')
}

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  { subject, email }: { subject?: string; email?: string },
) {
  if (subject) await user.type(screen.getByLabelText('Subject'), subject)
  if (email) await user.type(screen.getByLabelText('Customer email'), email)
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchTickets).mockResolvedValue([printer, password, invoice])
  vi.mocked(createTicket).mockResolvedValue(printer)
  vi.mocked(closeTicket).mockResolvedValue()
})

test('L1-01 ignores a slow response to an earlier search', async () => {
  const user = await renderBoard()
  const early = deferred<Ticket[]>()
  const late = deferred<Ticket[]>()
  vi.mocked(fetchTickets).mockReturnValueOnce(early.promise).mockReturnValueOnce(late.promise)

  await user.type(screen.getByLabelText('Search tickets'), 'pri')
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(2))
  await user.type(screen.getByLabelText('Search tickets'), 'nter')
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(3))

  await act(async () => late.resolve([printer]))
  await act(async () => early.resolve([password, invoice]))

  expect(subjects()).toEqual(['Printer offline'])
  expect(screen.getByText('1 ticket')).toBeInTheDocument()
})

test('L2-01 ignores a late failure of an earlier search', async () => {
  const user = await renderBoard()
  const early = deferred<Ticket[]>()
  const late = deferred<Ticket[]>()
  vi.mocked(fetchTickets).mockReturnValueOnce(early.promise).mockReturnValueOnce(late.promise)

  await user.type(screen.getByLabelText('Search tickets'), 'pri')
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(2))
  await user.type(screen.getByLabelText('Search tickets'), 'nter')
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(3))

  await act(async () => late.resolve([printer]))
  await act(async () => early.reject(new Error('offline')))

  expect(screen.getByText('1 ticket')).toBeInTheDocument()
})

test('L1-02 sends one request per pause in typing', async () => {
  const user = await renderBoard()
  await user.type(screen.getByLabelText('Search tickets'), 'printer')
  await waitFor(() =>
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'printer', status: 'open' }),
  )
  expect(fetchTickets).toHaveBeenCalledTimes(2)
})

test('L2-02 ignores spaces around the search text', async () => {
  const user = await renderBoard()
  await user.type(screen.getByLabelText('Search tickets'), ' printer ')
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(2))
  expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'printer', status: 'open' })
})

test('L1-03 says it is loading before the first response', async () => {
  const first = deferred<Ticket[]>()
  vi.mocked(fetchTickets).mockReturnValue(first.promise)
  render(<TicketBoard />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
  await act(async () => first.resolve([]))
  expect(screen.getByRole('status')).toHaveTextContent('No tickets found.')
})

test('L2-03 replaces the error with the list after a successful retry', async () => {
  vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
  const user = userEvent.setup()
  render(<TicketBoard />)
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('3 tickets')).toBeInTheDocument()
  expect(screen.queryByText('Could not load tickets.')).not.toBeInTheDocument()
})

test('L1-04 rejects a subject made only of spaces', async () => {
  const user = await renderBoard()
  await fillForm(user, { subject: '        ', email: 'ada@example.com' })
  expect(screen.getByText('Enter at least 5 characters.')).toBeInTheDocument()
  expect(createTicket).not.toHaveBeenCalled()
})

test('L2-04 accepts a subject of exactly 80 characters', async () => {
  const user = await renderBoard()
  await fillForm(user, { subject: 'a'.repeat(80), email: 'ada@example.com' })
  expect(createTicket).toHaveBeenCalledTimes(1)
})

test('L1-05 creates one ticket on a double click', async () => {
  const user = await renderBoard()
  vi.mocked(createTicket).mockReturnValue(deferred<Ticket>().promise)
  await fillForm(user, { subject: 'Broken chair', email: 'ada@example.com' })
  await user.click(screen.getByRole('button', { name: 'Creating…' }))
  expect(createTicket).toHaveBeenCalledTimes(1)
})

test('L2-05 keeps what the user typed when creating fails', async () => {
  const user = await renderBoard()
  vi.mocked(createTicket).mockRejectedValue(new Error('offline'))
  await fillForm(user, { subject: 'Broken chair', email: 'ada@example.com' })
  expect(await screen.findByText('Could not create the ticket. Try again.')).toBeInTheDocument()
  expect(screen.getByLabelText('Subject')).toHaveValue('Broken chair')
  expect(screen.getByLabelText('Customer email')).toHaveValue('ada@example.com')
})

test('L1-06 closes the dialog with Escape', async () => {
  const user = await renderBoard()
  await openDialog(user, 'Printer offline')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(closeTicket).not.toHaveBeenCalled()
})

test('L2-06 keeps focus inside the dialog with Shift+Tab', async () => {
  const user = await renderBoard()
  const dialog = await openDialog(user, 'Printer offline')
  await user.tab({ shift: true })
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
})

test('L1-07 returns focus to the button after cancelling', async () => {
  const user = await renderBoard()
  const dialog = await openDialog(user, 'Printer offline')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('button', { name: 'Close ticket: Printer offline' })).toHaveFocus()
})

test('L2-07 moves focus to the first invalid field', async () => {
  const user = await renderBoard()
  await fillForm(user, {})
  expect(screen.getByLabelText('Subject')).toHaveFocus()
})

test('L1-08 names each close button after its ticket', async () => {
  await renderBoard()
  for (const { subject } of [printer, password, invoice]) {
    expect(screen.getByRole('button', { name: `Close ticket: ${subject}` })).toBeInTheDocument()
  }
})

test('L2-08 links each error to its field', async () => {
  const user = await renderBoard()
  await fillForm(user, {})
  expect(screen.getByLabelText('Subject')).toHaveAccessibleDescription(
    'Enter at least 5 characters.',
  )
  expect(screen.getByLabelText('Customer email')).toHaveAccessibleDescription(
    'Enter a valid email address.',
  )
})

test('L1-09 keeps the same ticket expanded after sorting', async () => {
  const user = await renderBoard()
  await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')
  expect(within(row('Printer offline')).getByText('ada@example.com')).toBeInTheDocument()
  expect(screen.queryByText('kofi@example.com')).not.toBeInTheDocument()
})

test('L2-09 sorts by priority: high, normal, low', async () => {
  const user = await renderBoard()
  await user.selectOptions(screen.getByLabelText('Sort by'), 'priority')
  expect(subjects()).toEqual(['Password reset', 'Wrong invoice', 'Printer offline'])
})

test('L1-10 reopens the ticket when closing fails', async () => {
  const user = await renderBoard()
  vi.mocked(closeTicket).mockRejectedValue(new Error('offline'))
  const dialog = await openDialog(user, 'Printer offline')
  await user.click(within(dialog).getByRole('button', { name: 'Close ticket' }))
  expect(await screen.findByText('Could not close this ticket.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Close ticket: Printer offline' })).toBeInTheDocument()
})

test('L2-10 clears the old error when a second attempt works', async () => {
  const user = await renderBoard()
  vi.mocked(closeTicket).mockRejectedValueOnce(new Error('offline'))
  const first = await openDialog(user, 'Printer offline')
  await user.click(within(first).getByRole('button', { name: 'Close ticket' }))
  await screen.findByText('Could not close this ticket.')

  const second = await openDialog(user, 'Printer offline')
  await user.click(within(second).getByRole('button', { name: 'Close ticket' }))
  expect(within(row('Printer offline')).getByText('Closed')).toBeInTheDocument()
  expect(screen.queryByText('Could not close this ticket.')).not.toBeInTheDocument()
})

test('R11 moves focus to the subject after a ticket is closed', async () => {
  const user = await renderBoard()
  const dialog = await openDialog(user, 'Printer offline')
  await user.click(within(dialog).getByRole('button', { name: 'Close ticket' }))
  expect(screen.getByRole('heading', { name: 'Printer offline' })).toHaveFocus()
})

test('R17 clears the form and reloads the list after creating a ticket', async () => {
  const user = await renderBoard()
  await fillForm(user, { subject: ' Broken chair ', email: 'ada@example.com' })
  expect(await screen.findByText('Ticket created.')).toBeInTheDocument()
  expect(screen.getByLabelText('Subject')).toHaveValue('')
  expect(createTicket).toHaveBeenCalledWith({
    subject: 'Broken chair',
    email: 'ada@example.com',
    priority: 'normal',
  })
  await waitFor(() => expect(fetchTickets).toHaveBeenCalledTimes(2))
})

test('R1 loads open tickets first and refetches when the status filter changes', async () => {
  const user = await renderBoard()
  expect(fetchTickets).toHaveBeenCalledWith({ search: '', status: 'open' })
  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'closed' })
})
