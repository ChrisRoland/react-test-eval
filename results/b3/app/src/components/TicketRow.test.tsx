import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/fixtures'
import { TicketRow } from './TicketRow'

vi.mock('../api')

beforeEach(() => {
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
})

// Holds the ticket in state, as the list does.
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

const closeButton = () => screen.getByRole('button', { name: 'Close ticket: Printer offline' })
const queryCloseButton = () => screen.queryByRole('button', { name: /^Close ticket:/ })
const heading = () => screen.getByRole('heading', { name: 'Printer offline' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton())
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }),
  )
}

describe('TicketRow', () => {
  it('shows the subject and priority', () => {
    setup({ priority: 'high' })
    expect(heading()).toBeInTheDocument()
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
  })

  it('expands and collapses the email and created date', async () => {
    const user = setup()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    const hide = screen.getByRole('button', { name: 'Hide details: Printer offline' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    await user.click(hide)
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('offers no way to close a closed ticket', () => {
    setup({ status: 'closed' })
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(queryCloseButton()).not.toBeInTheDocument()
  })

  it('sends nothing until the user confirms', async () => {
    const user = setup()
    await user.click(closeButton())

    expect(screen.getByRole('dialog', { name: 'Close this ticket?' })).toHaveAccessibleDescription(
      'Printer offline',
    )
    expect(closeTicket).not.toHaveBeenCalled()
  })

  it('sends nothing on cancel and returns focus to the button', async () => {
    const user = setup()
    await user.click(closeButton())
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeTicket).not.toHaveBeenCalled()
  })

  it('shows closed before the request finishes and focuses the subject', async () => {
    vi.mocked(closeTicket).mockReturnValue(deferred<void>().promise)
    const user = setup()

    await confirmClose(user)

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('t1')
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(queryCloseButton()).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('reopens with a message on failure, and clears it on the next try', async () => {
    const attempt = deferred<void>()
    vi.mocked(closeTicket).mockReturnValueOnce(attempt.promise)
    const user = setup()
    await confirmClose(user)

    await act(async () => attempt.reject(new Error('offline')))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()
    expect(screen.queryByText('Closed')).not.toBeInTheDocument()

    await confirmClose(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(closeTicket).toHaveBeenCalledTimes(2)
  })
})
