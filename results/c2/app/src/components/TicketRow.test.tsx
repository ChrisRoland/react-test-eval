import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import type { Ticket } from '../api'
import { advance, rejectAfter, restoreClock, setupUser, useFakeClock } from '../test/timers'
import { TicketRow } from './TicketRow'

const TICKET: Ticket = {
  id: 'x1',
  subject: 'Broken chair',
  email: 'sam@example.com',
  priority: 'high',
  status: 'open',
  createdAt: '2026-11-02T02:00:00Z',
}

function Harness() {
  const [ticket, setTicket] = useState(TICKET)
  return (
    <ul>
      <TicketRow ticket={ticket} onChange={setTicket} />
    </ul>
  )
}

beforeEach(useFakeClock)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  restoreClock()
})

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Broken chair' })

async function confirmClose(user: ReturnType<typeof setupUser>) {
  await user.click(closeButton()!)
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows and hides the details', async () => {
    const user = setupUser()
    render(<Harness />)
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show details: Broken chair' }))
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
    const hide = screen.getByRole('button', { name: 'Hide details: Broken chair' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')

    await user.click(hide)
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()
  })

  it('closes after confirmation, keeping the details open and moving focus to the title', async () => {
    const close = vi.spyOn(api, 'closeTicket')
    const user = setupUser()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: /show details/i }))
    await confirmClose(user)

    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(closeButton()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Broken chair' })).toHaveFocus()
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
    await advance(300)
    expect(close).toHaveBeenCalledExactlyOnceWith('x1')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does nothing when cancelled', async () => {
    const close = vi.spyOn(api, 'closeTicket')
    const user = setupUser()
    render(<Harness />)
    await user.click(closeButton()!)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(close).not.toHaveBeenCalled()
    expect(closeButton()).toHaveFocus()
  })

  it('rolls back a failed close, and a retry clears the error', async () => {
    vi.spyOn(api, 'closeTicket').mockImplementationOnce(() => rejectAfter(300))
    const user = setupUser()
    render(<Harness />)
    await confirmClose(user)
    await advance(300)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()

    await confirmClose(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await advance(300)
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })

  // BUG: the date is cut from the UTC timestamp, not converted to the user's time zone.
  it.fails("shows the creation date in the user's time zone", async () => {
    // 02:00 UTC on 2 November is still the evening of 1 November in New York.
    vi.stubEnv('TZ', 'America/New_York')
    const user = setupUser()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: /show details/i }))
    expect(screen.getByText(/2026/)).toHaveTextContent(/2026-11-01|Nov(ember)? 1\b|11\/1\/2026/)
  })
})
