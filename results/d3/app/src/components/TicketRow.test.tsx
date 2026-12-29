import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, knownBug, makeTicket } from '../test/helpers'
import { TicketRow } from './TicketRow'

vi.mock('../api', () => ({ closeTicket: vi.fn() }))

let requests: ReturnType<typeof deferred<void>>[]

beforeEach(() => {
  requests = []
  vi.mocked(closeTicket).mockReset()
  vi.mocked(closeTicket).mockImplementation(() => {
    const request = deferred<void>()
    requests.push(request)
    return request.promise
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
})

function Harness({ initial }: { initial: Ticket }) {
  const [ticket, setTicket] = useState(initial)
  return (
    <ul>
      <TicketRow ticket={ticket} onChange={setTicket} />
    </ul>
  )
}

function setup(overrides: Partial<Ticket> = {}) {
  render(<Harness initial={makeTicket(overrides)} />)
  return userEvent.setup()
}

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Printer offline' })
const heading = () => screen.getByRole('heading', { name: 'Printer offline' })
const failure = () => screen.queryByRole('alert')

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton()!)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

function expectClosed() {
  expect(screen.getByText('Closed')).toBeInTheDocument()
  expect(closeButton()).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
}

function expectOpen() {
  expect(screen.queryByText('Closed')).not.toBeInTheDocument()
  expect(closeButton()).toBeInTheDocument()
}

describe('TicketRow', () => {
  it('expands and collapses the details, keeping the button label in step', async () => {
    const user = setup()
    const toggle = screen.getByRole('button', { name: 'Show details: Printer offline' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAccessibleName('Hide details: Printer offline')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('shows a closed ticket as closed, with no way to close it', () => {
    setup({ status: 'closed' })
    expectClosed()
  })

  it('sends nothing when the dialog is opened and cancelled', async () => {
    const user = setup()

    await user.click(closeButton()!)
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Printer offline')
    expect(closeTicket).not.toHaveBeenCalled()
    expectOpen()

    await user.keyboard('{Escape}')
    expect(closeButton()).toHaveFocus()
    expect(closeTicket).not.toHaveBeenCalled()
    expectOpen()
  })

  it('closes at once, moves focus to the subject, and stays closed on success', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: /Show details/ }))

    await confirmClose(user)
    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('t1')
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()

    await requests[0].resolve()
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(failure()).not.toBeInTheDocument()
  })

  it('reopens on failure, clears the message only on a new attempt, then succeeds', async () => {
    const user = setup()
    await confirmClose(user)

    await requests[0].reject()
    expectOpen()
    expect(failure()).toHaveTextContent('Could not close this ticket.')

    // Opening and cancelling the dialog is not yet trying again.
    await user.click(closeButton()!)
    await user.keyboard('{Escape}')
    expect(failure()).toBeInTheDocument()
    expect(closeTicket).toHaveBeenCalledTimes(1)

    await confirmClose(user)
    expectClosed()
    expect(failure()).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()

    await requests[1].resolve()
    expectClosed()
    expect(failure()).not.toBeInTheDocument()
  })

  knownBug('BUG: shows the date created in the user’s own time zone (requirement 7)', async () => {
    vi.stubEnv('TZ', 'America/New_York')
    // 9 pm on 2 November in New York.
    const user = setup({ createdAt: '2026-11-03T02:00:00Z' })

    await user.click(screen.getByRole('button', { name: /Show details/ }))

    expect(screen.getByText('2026-11-02')).toBeInTheDocument()
  })
})
