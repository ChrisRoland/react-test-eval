import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/fixtures'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')

beforeEach(() => {
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
})

function setup() {
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return { user: userEvent.setup(), onCreated }
}

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: 'Create ticket' })

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), '  Screen flickers  ')
  await user.type(email(), 'sam@example.com')
  await user.selectOptions(priority(), 'high')
}

describe('NewTicketForm validation', () => {
  it('shows no errors before the first submit', async () => {
    const { user } = setup()
    await user.type(subject(), 'abc')

    expect(subject()).toBeValid()
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('links each error to its field, sends nothing and focuses the subject', async () => {
    const { user, onCreated } = setup()
    await user.click(submit())

    expect(subject()).toBeInvalid()
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email()).toBeInvalid()
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')
    expect(subject()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('focuses the email when it is the first field with an error', async () => {
    const { user } = setup()
    await user.type(subject(), 'Screen flickers')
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
    expect(subject()).toBeValid()
    expect(subject()).not.toHaveAccessibleDescription()
    expect(email()).toBeInvalid()

    await user.type(email(), 'sam@example.com')
    expect(email()).toBeValid()
    expect(screen.queryByText('Enter a valid email address.')).not.toBeInTheDocument()
  })
})

describe('NewTicketForm submission', () => {
  it('sends trimmed values, then clears the form and reports success', async () => {
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())

    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).toBeValid()
    expect(onCreated).toHaveBeenCalledOnce()
  })

  it('cannot be submitted again while creating', async () => {
    const request = deferred<Ticket>()
    vi.mocked(createTicket).mockReturnValue(request.promise)
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())

    const busy = screen.getByRole('button', { name: 'Creating…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    await user.type(subject(), '{Enter}')
    expect(createTicket).toHaveBeenCalledOnce()
    expect(onCreated).not.toHaveBeenCalled()

    await act(async () => request.resolve(makeTicket()))
    expect(submit()).toBeEnabled()
  })

  it('keeps the input after a failure and can be submitted again', async () => {
    vi.mocked(createTicket).mockRejectedValueOnce(new Error('offline'))
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(subject()).toHaveValue('  Screen flickers  ')
    expect(email()).toHaveValue('sam@example.com')
    expect(priority()).toHaveValue('high')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())

    expect(createTicket).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledOnce()
  })
})
