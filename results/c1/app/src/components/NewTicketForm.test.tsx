import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { restoreTimers, setupFakeTimers, tick } from '../test/timers'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api', () => ({ createTicket: vi.fn() }))

let user: ReturnType<typeof setupFakeTimers>
const onCreated = vi.fn()

function later(ok: boolean) {
  return new Promise<Ticket>((resolve, reject) =>
    setTimeout(() => (ok ? resolve({} as Ticket) : reject(new Error('no'))), 300),
  )
}

beforeEach(() => {
  user = setupFakeTimers()
  onCreated.mockReset()
  vi.mocked(createTicket)
    .mockReset()
    .mockImplementation(() => later(true))
  render(<NewTicketForm onCreated={onCreated} />)
})
afterEach(restoreTimers)

const subject = () => screen.getByLabelText('Subject')
const email = () => screen.getByLabelText('Customer email')
const priority = () => screen.getByLabelText('Priority')
const submit = () => screen.getByRole('button', { name: /Creat/ })

async function fill() {
  await user.type(subject(), 'Broken screen')
  await user.type(email(), 'ada@example.com')
  await user.selectOptions(priority(), 'high')
}

describe('NewTicketForm', () => {
  it('shows no errors before the first submit', async () => {
    await user.type(subject(), 'ab')
    await user.tab()
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
  })

  it('shows both errors and focuses the first, then updates them live', async () => {
    await user.click(submit())
    expect(subject()).toHaveFocus()
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')

    await user.type(subject(), 'Broken screen')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(email()).toHaveAttribute('aria-invalid', 'true')

    await user.click(submit())
    expect(email()).toHaveFocus()
    expect(subject()).toHaveValue('Broken screen')
    expect(createTicket).not.toHaveBeenCalled()
  })

  it('sends trimmed values once, then resets for the next ticket', async () => {
    await user.type(subject(), '  Broken screen  ')
    await user.type(email(), '  ada@example.com  ')
    await user.selectOptions(priority(), 'high')
    await user.click(submit())

    expect(submit()).toBeDisabled()
    expect(submit()).toHaveTextContent('Creating…')
    await user.click(submit())
    await user.type(subject(), '{Enter}')
    await tick(300)

    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Broken screen',
      email: 'ada@example.com',
      priority: 'high',
    })
    expect(onCreated).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')

    // An empty second submit clears the old success message.
    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('keeps what was typed after a failure and can retry', async () => {
    vi.mocked(createTicket).mockImplementationOnce(() => later(false))
    await fill()
    await user.click(submit())
    await tick(300)

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket.')
    expect(subject()).toHaveValue('Broken screen')
    expect(email()).toHaveValue('ada@example.com')
    expect(priority()).toHaveValue('high')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await tick(300)
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledOnce()
  })

  // BUG: fields stay editable while saving, then success wipes them.
  // Passes once the field is either locked or keeps the new text.
  it.fails('BUG: does not throw away text typed while the ticket is saving', async () => {
    await fill()
    await user.click(submit())

    const locked = subject().matches(':disabled, [readonly]')
    await user.clear(subject())
    await user.type(subject(), 'Next problem')
    await tick(300)

    if (!locked) expect(subject()).toHaveValue('Next problem')
  })
})
