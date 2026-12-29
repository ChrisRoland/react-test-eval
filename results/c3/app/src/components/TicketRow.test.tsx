import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/factories'
import { TicketRow } from './TicketRow'

vi.mock('../api', () => ({ closeTicket: vi.fn() }))

beforeEach(() => {
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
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
  const user = userEvent.setup()
  render(<Harness initial={makeTicket(overrides)} />)
  return user
}
const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Monitor flickers' })
const toggle = () => screen.getByRole('button', { name: /details: Monitor flickers/ })
async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton()!)
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows and hides the details', async () => {
    const user = setup()
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()
    await user.click(toggle())
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()
    await user.click(toggle())
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()
  })

  it('offers no Close button for a closed ticket', () => {
    setup({ status: 'closed' })
    expect(closeButton()).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })

  it('changes nothing when the close is cancelled', async () => {
    const user = setup()
    await user.click(toggle())
    await user.click(closeButton()!)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(closeTicket).not.toHaveBeenCalled()
    expect(closeButton()).toHaveFocus()
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
  })

  it('closes at once, keeps details open and focuses the heading', async () => {
    vi.mocked(closeTicket).mockReturnValue(deferred().promise)
    const user = setup()
    await user.click(toggle())
    await confirmClose(user)
    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('a')
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Monitor flickers' })).toHaveFocus()
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
  })

  it('rolls back on failure, then lets a retry succeed and clears the error', async () => {
    const request = deferred()
    vi.mocked(closeTicket).mockReturnValueOnce(request.promise)
    const user = setup()
    await confirmClose(user)
    await act(async () => request.reject(new Error('offline')))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()

    await confirmClose(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })

  // BUG: the date is cut from the UTC timestamp, not shown in the user's time zone.
  it.fails('shows the creation date in local time', async () => {
    vi.stubEnv('TZ', 'Pacific/Auckland')
    const user = setup({ createdAt: '2026-11-03T20:00:00Z' }) // 4 November in Auckland
    await user.click(toggle())
    expect(screen.getAllByRole('definition')[1]).toHaveTextContent(
      /2026-11-04|4 Nov|Nov(ember)? 4|11\/4\/|04\/11\//,
    )
  })
})
