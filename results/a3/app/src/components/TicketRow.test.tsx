import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { TicketRow } from './TicketRow'

vi.mock('../api')
const closeMock = vi.mocked(closeTicket)

beforeEach(() => {
  vi.resetAllMocks()
})

// Holds the ticket in state, as the board does, so changes are rendered.
function Harness({ initial, onChange }: { initial: Ticket; onChange: (t: Ticket) => void }) {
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

function setup(ticket = makeTicket()) {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Harness initial={ticket} onChange={onChange} />)
  return { user, onChange }
}

const closeButton = () => screen.getByRole('button', { name: 'Close ticket: Screen is flickering' })

async function confirmClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(closeButton())
  await user.click(screen.getByRole('button', { name: 'Close ticket' }))
}

describe('TicketRow', () => {
  it('shows the subject and priority', () => {
    setup(makeTicket({ priority: 'high' }))
    expect(screen.getByRole('heading', { name: 'Screen is flickering' })).toBeInTheDocument()
    expect(screen.getByText('Priority: high')).toBeInTheDocument()
  })

  it('toggles the details', async () => {
    const { user } = setup()
    const toggle = screen.getByRole('button', { name: 'Show details: Screen is flickering' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName('Hide details: Screen is flickering')
    expect(screen.getByText('sam@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-11-05')).toBeInTheDocument()
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBeInTheDocument()

    await user.click(toggle)
    expect(screen.queryByText('sam@example.com')).not.toBeInTheDocument()
  })

  it('shows a closed ticket as closed, with no close button', () => {
    setup(makeTicket({ status: 'closed' }))
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /close ticket/i })).not.toBeInTheDocument()
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const { user, onChange } = setup()

    await user.click(closeButton())
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Screen is flickering')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closeButton()).toHaveFocus()
    expect(closeMock).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes optimistically and moves focus to the heading', async () => {
    closeMock.mockReturnValue(deferred<void>().promise)
    const { user, onChange } = setup()

    await confirmClose(user)

    expect(closeMock).toHaveBeenCalledWith('a')
    expect(onChange).toHaveBeenCalledWith(makeTicket({ status: 'closed' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.getByRole('heading')).toHaveFocus()
  })

  it('rolls back and shows an error on failure, then clears it on retry', async () => {
    const request = deferred<void>()
    closeMock.mockReturnValueOnce(request.promise).mockResolvedValueOnce()
    const { user, onChange } = setup()
    await confirmClose(user)

    await act(async () => request.reject(new Error('offline')))

    expect(onChange).toHaveBeenLastCalledWith(makeTicket())
    expect(screen.getByRole('alert')).toHaveTextContent('Could not close this ticket.')
    expect(closeButton()).toBeInTheDocument()

    await confirmClose(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
  })
})
