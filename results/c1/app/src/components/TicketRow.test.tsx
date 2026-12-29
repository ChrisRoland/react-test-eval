import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { restoreTimers, setupFakeTimers, tick } from '../test/timers'
import { TicketRow } from './TicketRow'

vi.mock('../api', () => ({ closeTicket: vi.fn() }))

const base: Ticket = {
  id: 't1',
  subject: 'Broken screen',
  email: 'ada@example.com',
  priority: 'high',
  status: 'open',
  createdAt: '2026-11-03T12:00:00Z',
}

function Harness({ initial = base }: { initial?: Ticket }) {
  const [ticket, setTicket] = useState(initial)
  return (
    <ul>
      <TicketRow ticket={ticket} onChange={setTicket} />
    </ul>
  )
}

let user: ReturnType<typeof setupFakeTimers>

beforeEach(() => {
  user = setupFakeTimers()
  vi.mocked(closeTicket).mockReset().mockResolvedValue()
})
afterEach(() => {
  restoreTimers()
  vi.unstubAllEnvs()
})

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Broken screen' })
const toggle = () => screen.getByRole('button', { name: /details: Broken screen/ })

async function confirmClose() {
  await user.click(closeButton()!)
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

function rejectLater() {
  vi.mocked(closeTicket).mockImplementationOnce(
    () => new Promise((_, reject) => setTimeout(() => reject(new Error('no')), 300)),
  )
}

describe('TicketRow', () => {
  it('shows and hides the details', async () => {
    render(<Harness />)
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    await user.click(toggle())
    expect(toggle()).toHaveAccessibleName('Hide details: Broken screen')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()

    await user.click(toggle())
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
  })

  it('offers no close button for a closed ticket', () => {
    render(<Harness initial={{ ...base, status: 'closed' }} />)
    expect(closeButton()).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })

  it('does nothing on cancel, and the details stay open', async () => {
    render(<Harness />)
    await user.click(toggle())
    await user.click(closeButton()!)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(closeTicket).not.toHaveBeenCalled()
    expect(closeButton()).toHaveFocus()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
  })

  it('closes at once, moves focus to the heading, and keeps the details open', async () => {
    render(<Harness />)
    await user.click(toggle())
    await confirmClose()

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('t1')
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Broken screen' })).toHaveFocus()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
  })

  it('rolls back a failed close, then succeeds on retry and clears the error', async () => {
    render(<Harness />)
    await user.click(toggle())
    rejectLater()
    await confirmClose()
    expect(screen.getByText('Closed')).toBeInTheDocument()

    await tick(300)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()

    await confirmClose()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })

  // BUG: the date is cut from the UTC string, not converted to the reader's time zone.
  it.fails('BUG: shows the creation date in local time', async () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    // 7pm on 2 November in Los Angeles
    render(<Harness initial={{ ...base, createdAt: '2026-11-03T03:00:00Z' }} />)
    await user.click(toggle())
    expect(screen.getByRole('listitem')).toHaveTextContent(
      /2026-11-02|11\/0?2\/2026|Nov(ember)? 2, 2026|2 Nov(ember)? 2026/,
    )
  })
})
