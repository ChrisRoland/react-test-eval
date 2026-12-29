import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')

const onCreated = vi.fn()

beforeEach(() => {
  onCreated.mockReset()
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
})

function setup() {
  const user = userEvent.setup()
  render(<NewTicketForm onCreated={onCreated} />)
  return user
}

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: 'Create ticket' })

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), 'Screen flickers')
  await user.type(email(), 'sam@example.com')
  await user.selectOptions(priority(), 'high')
}

function expectFilled() {
  expect(subject()).toHaveValue('Screen flickers')
  expect(email()).toHaveValue('sam@example.com')
  expect(priority()).toHaveValue('high')
}

describe('NewTicketForm validation', () => {
  it('shows no errors before the first submit', async () => {
    const user = setup()

    await user.type(subject(), 'abc')
    await user.tab()

    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('links each error to its field and sends nothing', async () => {
    const user = setup()

    await user.click(submit())

    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(subject()).toHaveAttribute('aria-invalid', 'true')
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('focuses the subject when both fields are invalid', async () => {
    const user = setup()
    await user.click(submit())
    expect(subject()).toHaveFocus()
  })

  it('focuses the email when only the email is invalid', async () => {
    const user = setup()
    await user.type(subject(), 'Screen flickers')

    await user.click(submit())

    expect(email()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
  })

  it('removes each error as soon as its value is valid', async () => {
    const user = setup()
    await user.click(submit())

    await user.type(subject(), 'abcd')
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    await user.type(subject(), 'e')
    expect(subject()).not.toHaveAccessibleDescription()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')

    await user.type(email(), 'sam@example.com')
    expect(email()).not.toHaveAccessibleDescription()
    expect(screen.queryByText('Enter a valid email address.')).not.toBeInTheDocument()
  })
})

describe('NewTicketForm submission', () => {
  it('sends trimmed values and the chosen priority', async () => {
    const user = setup()
    await user.type(subject(), '  Screen flickers  ')
    await user.type(email(), '  sam@example.com  ')
    await user.selectOptions(priority(), 'low')

    await user.click(submit())

    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'low',
    })
  })

  it('cannot be submitted again while creating', async () => {
    vi.mocked(createTicket).mockReturnValue(deferred<Ticket>().promise)
    const user = setup()
    await fill(user)

    await user.click(submit())
    const busy = screen.getByRole('button', { name: 'Creating…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    await user.type(subject(), '{Enter}')

    expect(createTicket).toHaveBeenCalledOnce()
  })

  it('clears the form, confirms and reports success', async () => {
    const request = deferred<Ticket>()
    vi.mocked(createTicket).mockReturnValue(request.promise)
    const user = setup()
    await fill(user)
    await user.click(submit())
    expect(onCreated).not.toHaveBeenCalled()

    await act(async () => request.resolve(makeTicket()))

    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(submit()).toBeEnabled()
    expect(onCreated).toHaveBeenCalledOnce()
  })

  it('keeps the input after a failure and can be submitted again', async () => {
    vi.mocked(createTicket).mockRejectedValueOnce(new Error('offline'))
    const user = setup()
    await fill(user)

    await user.click(submit())

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expectFilled()
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())

    expect(createTicket).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledOnce()
  })
})
