import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket, type Deferred } from '../test/utils'
import { TicketRow } from './TicketRow'

vi.mock('../api')

let requests: Deferred<void>[]
const onChange = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  requests = []
  vi.mocked(closeTicket).mockImplementation(() => {
    const request = deferred<void>()
    requests.push(request)
    return request.promise
  })
})

function Harness({ initial }: { initial: Ticket }) {
  const [ticket, setTicket] = useState(initial)
  return (
    <ul>
      <TicketRow
        ticket={ticket}
        onChange={(next) => {
          onChange(next)
          setTicket(next)
        }}
      />
    </ul>
  )
}

function setup(overrides: Partial<Ticket> = {}) {
  render(<Harness initial={makeTicket(overrides)} />)
  return userEvent.setup()
}

const closeButton = () => screen.queryByRole('button', { name: 'Close ticket: Printer is broken' })
const heading = () => screen.getByRole('heading', { name: 'Printer is broken' })
const dialog = () => screen.queryByRole('dialog')

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton()!)
  await user.tab()
  await user.keyboard('{Enter}')
}

function expectOpen() {
  expect(closeButton()).toBeInTheDocument()
  expect(screen.queryByText('Closed')).not.toBeInTheDocument()
}

function expectClosed() {
  expect(closeButton()).not.toBeInTheDocument()
  expect(screen.getByText('Closed')).toBeInTheDocument()
}

describe('TicketRow', () => {
  it('shows and hides the email and created date', async () => {
    const user = setup()
    expect(screen.getByText('Priority: normal')).toBeInTheDocument()
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()

    const show = screen.getByRole('button', { name: 'Show details: Printer is broken' })
    expect(show).toHaveAttribute('aria-expanded', 'false')
    await user.click(show)

    const hide = screen.getByRole('button', { name: 'Hide details: Printer is broken' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-03')).toBeInTheDocument()
    expect(document.getElementById(hide.getAttribute('aria-controls')!)).toBeInTheDocument()

    await user.click(hide)
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument()
    expect(closeTicket).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('offers no way to close a closed ticket, with or without details open', async () => {
    const user = setup({ status: 'closed' })
    expectClosed()
    await user.click(screen.getByRole('button', { name: /show details/i }))
    expectClosed()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
  })

  it('sends nothing until confirmed, and nothing at all when cancelled', async () => {
    const user = setup()
    await user.click(closeButton()!)
    expect(dialog()).toHaveAccessibleName('Close this ticket?')
    expect(dialog()).toHaveAccessibleDescription('Printer is broken')
    expect(closeTicket).not.toHaveBeenCalled()
    expectOpen()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(dialog()).not.toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeTicket).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows closed at once, focuses the subject, and stays closed on success', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: /show details/i }))
    await confirmClose(user)

    expect(closeTicket).toHaveBeenCalledExactlyOnceWith('a')
    expect(dialog()).not.toBeInTheDocument()
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()

    await requests[0].resolve()
    expectClosed()
    expect(heading()).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reopens on failure, then clears the message on the next try', async () => {
    const user = setup()
    await confirmClose(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await requests[0].reject()
    expectOpen()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(heading()).toHaveFocus()

    await confirmClose(user)
    expectClosed()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(closeTicket).toHaveBeenCalledTimes(2)

    await requests[1].resolve()
    expectClosed()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the failure message if the retry is cancelled', async () => {
    const user = setup()
    await confirmClose(user)
    await requests[0].reject()

    await user.click(closeButton()!)
    await user.keyboard('{Escape}')
    expectOpen()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeTicket).toHaveBeenCalledTimes(1)
  })
})
