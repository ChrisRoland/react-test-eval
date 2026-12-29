import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, knownBug, makeTicket } from '../test/helpers'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api', () => ({ createTicket: vi.fn() }))

let requests: ReturnType<typeof deferred<Ticket>>[]

beforeEach(() => {
  requests = []
  vi.mocked(createTicket).mockReset()
  vi.mocked(createTicket).mockImplementation(() => {
    const request = deferred<Ticket>()
    requests.push(request)
    return request.promise
  })
})

function setup() {
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return { user: userEvent.setup(), onCreated }
}

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: /Creat/ })

const SUBJECT_ERROR = 'Enter at least 5 characters.'
const EMAIL_ERROR = 'Enter a valid email address.'

function expectError(field: HTMLElement, message: string | null) {
  if (message) {
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(message)
    expect(screen.getByText(message)).toBeInTheDocument()
  } else {
    expect(field).toHaveAttribute('aria-invalid', 'false')
    expect(field).not.toHaveAccessibleDescription()
  }
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), '  Screen flickers  ')
  await user.type(email(), 'a@example.com')
  await user.selectOptions(priority(), 'high')
}

function expectFilled() {
  expect(subject()).toHaveValue('  Screen flickers  ')
  expect(email()).toHaveValue('a@example.com')
  expect(priority()).toHaveValue('high')
}

function expectEmpty() {
  expect(subject()).toHaveValue('')
  expect(email()).toHaveValue('')
  expect(priority()).toHaveValue('normal')
}

describe('NewTicketForm', () => {
  it('shows no errors before the first attempt to submit', async () => {
    const { user } = setup()

    await user.type(subject(), 'ab')
    await user.tab()

    expectError(subject(), null)
    expectError(email(), null)
  })

  it('shows errors on submit, then clears and restores each as its value changes', async () => {
    const { user, onCreated } = setup()

    await user.click(submit())
    expectError(subject(), SUBJECT_ERROR)
    expectError(email(), EMAIL_ERROR)
    expect(subject()).toHaveFocus()

    await user.type(subject(), 'abcd')
    expectError(subject(), SUBJECT_ERROR)
    await user.type(subject(), 'e')
    expectError(subject(), null)
    expectError(email(), EMAIL_ERROR)

    await user.click(submit())
    expect(email()).toHaveFocus()

    await user.type(email(), 'a@example.com')
    expectError(email(), null)

    await user.type(subject(), '{Backspace}')
    expectError(subject(), SUBJECT_ERROR)
    expectError(email(), null)

    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says when the subject is too long', async () => {
    const { user } = setup()
    await user.type(subject(), 'a'.repeat(81))
    await user.type(email(), 'a@example.com')

    await user.click(submit())

    expectError(subject(), 'Use 80 characters or fewer.')
    expect(subject()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
  })

  it('creates once, then clears the form and reports success', async () => {
    const { user, onCreated } = setup()
    await fill(user)

    await user.click(submit())
    expect(submit()).toHaveTextContent('Creating…')
    expect(submit()).toBeDisabled()
    expectFilled()

    await user.click(submit())
    await user.type(email(), '{Enter}')
    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'a@example.com',
      priority: 'high',
    })
    expect(onCreated).not.toHaveBeenCalled()

    await requests[0].resolve(makeTicket())
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(submit()).toHaveTextContent('Create ticket')
    expect(submit()).toBeEnabled()
    expect(onCreated).toHaveBeenCalledOnce()
    expectEmpty()
    expectError(subject(), null)
    expectError(email(), null)

    // The next, invalid, attempt replaces the success message with errors.
    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expectError(subject(), SUBJECT_ERROR)
    expect(createTicket).toHaveBeenCalledOnce()
  })

  it('keeps the input after a failure and succeeds on resubmission', async () => {
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())

    await requests[0].reject()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(submit()).toBeEnabled()
    expect(submit()).toHaveTextContent('Create ticket')
    expect(onCreated).not.toHaveBeenCalled()
    expectFilled()

    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(submit()).toBeDisabled()

    await requests[1].resolve(makeTicket())
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onCreated).toHaveBeenCalledOnce()
    expectEmpty()
  })

  it('drops the failure message when the next attempt is invalid', async () => {
    const { user } = setup()
    await fill(user)
    await user.click(submit())
    await requests[0].reject()

    await user.clear(email())
    await user.click(submit())

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectError(email(), EMAIL_ERROR)
    expect(email()).toHaveFocus()
    expect(createTicket).toHaveBeenCalledOnce()
  })

  knownBug('BUG: does not throw away text typed while the ticket is being created', async () => {
    const { user } = setup()
    await fill(user)
    await user.click(submit())

    await user.clear(subject())
    await user.type(subject(), 'My next ticket')
    await requests[0].resolve(makeTicket())

    expect(subject()).toHaveValue('My next ticket')
  })
})
