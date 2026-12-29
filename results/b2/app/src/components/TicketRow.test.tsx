import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketRow } from './TicketRow'

vi.mock('../api')

beforeEach(() => {
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
})

// Holds the ticket in state, as the list does, so changes show up in the row.
function Harness({ initial }: { initial: Ticket }) {
  const [ticket, setTicket] = useState(initial)
  return (
    <ul>
      <TicketRow ticket={ticket} onChange={setTicket} />
    </ul>
  )
}

function setup(overrides: Partial<Ticket> = {}) {
  const user = userEvent.setup()
  render(<Harness initial={makeTicket(overrides)} />)
  return user
}

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Printer offline' })
const heading = () => screen.getByRole('heading', { name: 'Printer offline' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton()!)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows the subject and priority, with details hidden', () => {
    setup({ priority: 'high' })

    expect(heading()).toBeInTheDocument()
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('expands and collapses the email and creation date', async () => {
    const user = setup()

    await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))
    const hide = screen.getByRole('button', { name: 'Hide details: Printer offline' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    await user.click(hide)
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('says Closed and offers no close button for a closed ticket', () => {
    setup({ status: 'closed' })

    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(closeButton()).not.toBeInTheDocument()
  })

  it('sends nothing until the user confirms', async () => {
    const user = setup()

    await user.click(closeButton()!)

    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Printer offline')
    expect(closeTicket).not.toHaveBeenCalled()
  })

  it.each(['click', 'Escape'])('sends nothing when cancelled by %s', async (method) => {
    const user = setup()
    await user.click(closeButton()!)

    if (method === 'click') await user.click(screen.getByRole('button', { name: 'Cancel' }))
    else await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closeTicket).not.toHaveBeenCalled()
    expect(closeButton()).toHaveFocus()
  })

  it('shows closed before the request ends and focuses the subject', async () => {
    vi.mocked(closeTicket).mockReturnValue(deferred().promise)
    const user = setup()

    await confirmClose(user)

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('t1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(closeButton()).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('reopens on failure and clears the message on the next attempt', async () => {
    const attempt = deferred()
    const retry = deferred()
    vi.mocked(closeTicket)
      .mockReturnValueOnce(attempt.promise)
      .mockReturnValueOnce(retry.promise)
    const user = setup()

    await confirmClose(user)
    await act(async () => attempt.reject(new Error('offline')))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()
    expect(screen.queryByText('Closed')).not.toBeInTheDocument()

    await confirmClose(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await act(async () => retry.resolve())
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })
})
