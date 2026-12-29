// The board against the real API, in StrictMode as main.tsx renders it.
import { render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advance, knownBug, setupUserWithFakeTimers } from '../test/helpers'

let user: ReturnType<typeof setupUserWithFakeTimers>

beforeEach(async () => {
  // The API keeps its data in module state, so each test gets a fresh copy.
  vi.resetModules()
  user = setupUserWithFakeTimers()
  const { TicketBoard } = await import('./TicketBoard')
  render(
    <StrictMode>
      <TicketBoard />
    </StrictMode>,
  )
  await advance(300)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const row = (subject: string) => screen.getByRole('heading', { name: subject }).closest('li')!
const count = (message: string) => expect(screen.getByText(message)).toBeInTheDocument()

async function createTicket() {
  await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Screen flickers')
  await user.type(screen.getByRole('textbox', { name: 'Customer email' }), 'a@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
  await advance(300)
}

async function close(subject: string) {
  await user.click(screen.getByRole('button', { name: `Close ticket: ${subject}` }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

describe('TicketBoard with the real API', () => {
  it('creates, closes, filters and searches one ticket', async () => {
    count('3 tickets')

    await createTicket()
    count('Ticket created.')
    count('Loading tickets…')
    await advance(300)
    count('4 tickets')

    await close('Screen flickers')
    expect(within(row('Screen flickers')).getByText('Closed')).toBeInTheDocument()
    await advance(300)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'closed')
    await advance(300)
    count('2 tickets')
    expect(row('Screen flickers')).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'flick')
    await advance(300)
    count('Loading tickets…')
    await advance(300)
    count('1 ticket')
  })

  knownBug(
    'BUG: a ticket closed while the list reloads stays closed (requirement 11)',
    async () => {
      await createTicket()
      // The reload is now running.
      await close('Printer offline on second floor')
      await advance(1000)

      expect(
        within(row('Printer offline on second floor')).getByText('Closed'),
      ).toBeInTheDocument()
    },
  )
})
