import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api', () => ({ createTicket: vi.fn() }))

beforeEach(() => {
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
})

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: 'Create ticket' })

function setup() {
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<NewTicketForm onCreated={onCreated} />)
  return { user, onCreated }
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), '  Broken keyboard  ')
  await user.type(email(), 'sam@example.com')
  await user.selectOptions(priority(), 'high')
}

describe('NewTicketForm', () => {
  it('shows no errors before the first submit', async () => {
    const { user } = setup()
    await user.type(subject(), 'ab')
    await user.tab()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('links errors to their fields, sends nothing and focuses the first', async () => {
    const { user, onCreated } = setup()
    await user.click(submit())

    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')
    expect(subject()).toHaveAttribute('aria-invalid', 'true')
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(subject()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('focuses the email when it is the only invalid field', async () => {
    const { user } = setup()
    await user.type(subject(), 'Broken keyboard')
    await user.click(submit())
    expect(email()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
  })

  it('removes each error as soon as its value is valid', async () => {
    const { user } = setup()
    await user.click(submit())

    await user.type(subject(), 'abcd')
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    await user.type(subject(), 'e')
    expect(subject()).not.toHaveAccessibleDescription()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')

    await user.type(email(), 'sam@example.com')
    expect(email()).not.toHaveAccessibleDescription()
  })

  it('cannot be submitted again while creating', async () => {
    vi.mocked(createTicket).mockReturnValue(deferred<Ticket>().promise)
    const { user } = setup()
    await fill(user)
    await user.click(submit())

    const busy = screen.getByRole('button', { name: 'Creating…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    await user.type(subject(), '{Enter}')
    expect(createTicket).toHaveBeenCalledOnce()
  })

  it('sends trimmed values, then clears, confirms and notifies', async () => {
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())

    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Broken keyboard',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).not.toHaveAccessibleDescription()
    expect(onCreated).toHaveBeenCalledOnce()
  })

  it('keeps the input after a failure and can be submitted again', async () => {
    const request = deferred<Ticket>()
    vi.mocked(createTicket).mockReturnValueOnce(request.promise)
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())
    await act(async () => request.reject(new Error('offline')))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(subject()).toHaveValue('  Broken keyboard  ')
    expect(email()).toHaveValue('sam@example.com')
    expect(priority()).toHaveValue('high')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    expect(createTicket).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onCreated).toHaveBeenCalledOnce()
  })
})
