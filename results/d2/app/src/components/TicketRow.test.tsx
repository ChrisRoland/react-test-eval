import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { holdRequests, makeTicket } from '../test/helpers'
import { knownBug } from '../test/knownBug'
import { TicketRow } from './TicketRow'

vi.mock('../api')

let closes: ReturnType<typeof holdRequests<[string], void>>

beforeEach(() => {
  vi.resetAllMocks()
  closes = holdRequests(vi.mocked(closeTicket))
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const onChange = vi.fn<(ticket: Ticket) => void>()

function Harness({ initial }: { initial: Ticket }) {
  const [ticket, setTicket] = useState(initial)
  return (
    <ul>
      <TicketRow
        ticket={ticket}
        onChange={(updated) => {
          onChange(updated)
          setTicket(updated)
        }}
      />
    </ul>
  )
}

function setup(overrides: Partial<Ticket> = {}) {
  const user = userEvent.setup()
  const ticket = makeTicket(overrides)
  render(<Harness initial={ticket} />)
  return { user, ticket }
}

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Printer offline' })
const heading = () => screen.getByRole('heading', { name: 'Printer offline' })
const dialog = () => screen.queryByRole('dialog')
const confirm = () => screen.getByRole('button', { name: 'Close ticket' })

function expectOpen() {
  expect(closeButton()).toBeInTheDocument()
  expect(screen.queryByText('Closed')).not.toBeInTheDocument()
}

function expectClosed() {
  expect(closeButton()).not.toBeInTheDocument()
  expect(screen.getByText('Closed')).toBeInTheDocument()
}

describe('TicketRow', () => {
  it('expands and collapses the details, with matching button name and state', async () => {
    const { user } = setup()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    const show = screen.getByRole('button', { name: 'Show details: Printer offline' })
    expect(show).toHaveAttribute('aria-expanded', 'false')
    await user.click(show)

    const hide = screen.getByRole('button', { name: 'Hide details: Printer offline' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()
    expect(document.getElementById(hide.getAttribute('aria-controls')!)).toHaveTextContent(
      'ada@example.com',
    )
    expectOpen()

    await user.click(hide)
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
    expect(show).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows a closed ticket as closed, with details still available', async () => {
    const { user } = setup({ status: 'closed' })
    expectClosed()

    await user.click(screen.getByRole('button', { name: /^Show details/ }))
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expectClosed()
  })

  it('sends nothing on cancel, returns focus, then closes on confirm', async () => {
    const { user, ticket } = setup()
    await user.click(closeButton()!)
    expect(dialog()).toHaveAccessibleDescription('Printer offline')
    expect(closeTicket).not.toHaveBeenCalled()
    expectOpen()

    await user.keyboard('{Escape}')
    expect(dialog()).not.toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeTicket).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    await user.tab()
    expect(confirm()).toHaveFocus()
    await user.keyboard('{Enter}')

    // Closed before the server has answered.
    expect(dialog()).not.toBeInTheDocument()
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(onChange.mock.lastCall).toEqual([{ ...ticket, status: 'closed' }])
    expect(closes.map((request) => request.args)).toEqual([['t1']])

    await closes[0].succeed()
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reopens on failure, then clears the message on the next try', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /^Show details/ }))
    await user.click(closeButton()!)
    await user.click(confirm())
    expectClosed()

    await closes[0].fail()
    expectOpen()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()

    await user.click(closeButton()!)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expectOpen()
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await user.click(closeButton()!)
    await user.click(confirm())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectClosed()
    expect(heading()).toHaveFocus()

    await closes[1].succeed()
    expectClosed()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  describe('known bugs', () => {
    knownBug("shows the creation date in the user's time zone", async () => {
      // 23:30 UTC on 3 November is 4 November in Tokyo.
      vi.stubEnv('TZ', 'Asia/Tokyo')
      const { user } = setup({ createdAt: '2026-11-03T23:30:00Z' })
      await user.click(screen.getByRole('button', { name: /^Show details/ }))
      expect(screen.getByText('2026-11-04')).toBeInTheDocument()
    })
  })
})
