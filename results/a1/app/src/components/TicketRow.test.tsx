import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { TicketRow } from './TicketRow'

vi.mock('../api', () => ({ closeTicket: vi.fn() }))

const closeMock = vi.mocked(closeTicket)

const ticket: Ticket = {
  id: '7',
  subject: 'Broken screen',
  email: 'a@example.com',
  priority: 'high',
  status: 'open',
  createdAt: '2026-11-03T09:15:00Z',
}

beforeEach(() => {
  closeMock.mockReset()
  closeMock.mockResolvedValue()
})

// Holds the ticket in state, as the board does.
function Harness({ initial }: { initial: Ticket }) {
  const [current, setCurrent] = useState(initial)
  return (
    <ul>
      <TicketRow ticket={current} onChange={setCurrent} />
    </ul>
  )
}

function setup(initial = ticket) {
  render(<Harness initial={initial} />)
  return userEvent.setup()
}

const closeButton = () => screen.getByRole('button', { name: 'Close ticket: Broken screen' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton())
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows the subject and priority with details hidden', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Broken screen' })).toBeInTheDocument()
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
    expect(screen.queryByText('a@example.com')).not.toBeInTheDocument()
  })

  it('shows and hides the details', async () => {
    const user = setup()

    await user.click(screen.getByRole('button', { name: 'Show details: Broken screen' }))
    expect(screen.getByText('a@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    const hide = screen.getByRole('button', { name: 'Hide details: Broken screen' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    await user.click(hide)
    expect(screen.queryByText('a@example.com')).not.toBeInTheDocument()
  })

  it('shows a closed ticket without a close button', () => {
    setup({ ...ticket, status: 'closed' })
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /close ticket/i })).not.toBeInTheDocument()
  })

  it('does nothing when the dialog is cancelled', async () => {
    const user = setup()

    await user.click(closeButton())
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Broken screen')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closeMock).not.toHaveBeenCalled()
    expect(closeButton()).toHaveFocus()
  })

  it('closes optimistically and moves focus to the heading', async () => {
    closeMock.mockReturnValue(new Promise(() => {}))
    const user = setup()

    await confirmClose(user)

    expect(closeMock).toHaveBeenCalledExactlyOnceWith('7')
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Broken screen' })).toHaveFocus()
  })

  it('rolls back and shows an error on failure, then clears it on retry', async () => {
    closeMock.mockRejectedValueOnce(new Error('offline'))
    const user = setup()

    await confirmClose(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()

    await confirmClose(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })
})
