import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketRow } from './TicketRow'

vi.mock('../api', () => ({ closeTicket: vi.fn() }))

beforeEach(() => {
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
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
  const user = userEvent.setup()
  render(<Harness initial={makeTicket(overrides)} />)
  return user
}

const closeButton = () => screen.getByRole('button', { name: 'Close ticket: Printer offline' })
const subject = () => screen.getByRole('heading', { name: 'Printer offline' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton())
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('expands and collapses the email and creation date', async () => {
    const user = setup()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    const show = screen.getByRole('button', { name: 'Show details: Printer offline' })
    expect(show).toHaveAttribute('aria-expanded', 'false')
    await user.click(show)

    expect(show).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide details: Printer offline' }))
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('shows a closed ticket as Closed with no close button', () => {
    setup({ status: 'closed' })
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Close ticket/ })).not.toBeInTheDocument()
  })

  it('sends nothing until confirmed', async () => {
    const user = setup()
    await user.click(closeButton())
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Printer offline')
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
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(subject()).toHaveFocus()
  })

  it('reopens on failure, and clears the message on the next try', async () => {
    const request = deferred<void>()
    vi.mocked(closeTicket).mockReturnValueOnce(request.promise)
    const user = setup()
    await confirmClose(user)
    await act(async () => request.reject(new Error('offline')))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()

    await confirmClose(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(closeTicket).toHaveBeenCalledTimes(2)
  })
})
