import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { makeTicket } from '../test/makeTicket'
import { TicketRow } from './TicketRow'

vi.mock('../api')

const closeMock = vi.mocked(closeTicket)

beforeEach(() => {
  vi.resetAllMocks()
  closeMock.mockResolvedValue()
})

// Holds the ticket in state, as the board does, so onChange re-renders the row.
function setup(overrides: Partial<Ticket> = {}) {
  const ticket = makeTicket(overrides)
  const onChange = vi.fn()
  function Harness() {
    const [current, setCurrent] = useState(ticket)
    return (
      <TicketRow
        ticket={current}
        onChange={(next) => {
          onChange(next)
          setCurrent(next)
        }}
      />
    )
  }
  const user = userEvent.setup()
  render(<Harness />)
  return { user, ticket, onChange }
}

const closeButton = () => screen.getByRole('button', { name: 'Close ticket: Printer offline' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton())
  // The dialog's own button has no ticket subject in its name.
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows the subject and priority with details collapsed', () => {
    setup({ priority: 'high' })

    expect(screen.getByRole('heading', { name: 'Printer offline' })).toBeInTheDocument()
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('shows and hides the details', async () => {
    const { user } = setup()
    const toggle = screen.getByRole('button', { name: 'Show details: Printer offline' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggle)

    expect(toggle).toHaveAccessibleName('Hide details: Printer offline')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('shows a closed ticket without a close button', () => {
    setup({ status: 'closed' })

    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Close ticket/ })).not.toBeInTheDocument()
  })

  it('asks for confirmation before closing', async () => {
    const { user, onChange } = setup()

    await user.click(closeButton())

    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Printer offline')
    expect(closeMock).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does nothing when cancelled, and restores focus', async () => {
    const { user, onChange } = setup()
    await user.click(closeButton())

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeMock).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes optimistically and moves focus to the heading', async () => {
    // Never settles, so everything asserted here happens before the server replies.
    closeMock.mockReturnValue(new Promise(() => {}))
    const { user, ticket, onChange } = setup()

    await confirmClose(user)

    expect(closeMock).toHaveBeenCalledExactlyOnceWith('t1')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...ticket, status: 'closed' })
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Printer offline' })).toHaveFocus()
  })

  it('rolls back and reports an error when closing fails', async () => {
    closeMock.mockRejectedValue(new Error('offline'))
    const { user, ticket, onChange } = setup()

    await confirmClose(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(onChange).toHaveBeenLastCalledWith(ticket)
    expect(closeButton()).toBeInTheDocument()
  })

  it('clears the error when closing is retried', async () => {
    closeMock.mockRejectedValueOnce(new Error('offline'))
    const { user } = setup()
    await confirmClose(user)
    await screen.findByRole('alert')

    await confirmClose(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })
})
