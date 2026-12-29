import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, knownBug, makeTicket, type Deferred } from '../test/utils'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')

let requests: Deferred<Ticket>[]
const onCreated = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  requests = []
  vi.mocked(createTicket).mockImplementation(() => {
    const request = deferred<Ticket>()
    requests.push(request)
    return request.promise
  })
})

function setup() {
  render(<NewTicketForm onCreated={onCreated} />)
  return userEvent.setup()
}

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: /create ticket|creating/i })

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
  await user.type(subject(), 'Screen flickers')
  await user.type(email(), 'sam@example.com')
  await user.selectOptions(priority(), 'high')
}

function expectValues(subjectValue: string, emailValue: string, priorityValue: string) {
  expect(subject()).toHaveValue(subjectValue)
  expect(email()).toHaveValue(emailValue)
  expect(priority()).toHaveValue(priorityValue)
}

describe('NewTicketForm', () => {
  it('shows no errors before the first submit', async () => {
    const user = setup()
    await user.type(subject(), 'ab')
    await user.type(email(), 'nope')
    await user.tab()
    expectError(subject(), null)
    expectError(email(), null)
  })

  it('walks through fixing and breaking each field after a failed submit', async () => {
    const user = setup()
    await user.click(submit())
    expectError(subject(), 'Enter at least 5 characters.')
    expectError(email(), 'Enter a valid email address.')
    expect(subject()).toHaveFocus()

    await user.type(subject(), 'abcd')
    expectError(subject(), 'Enter at least 5 characters.')
    await user.type(subject(), 'e')
    expectError(subject(), null)
    expectError(email(), 'Enter a valid email address.')

    await user.click(submit())
    expect(email()).toHaveFocus()

    await user.type(email(), 'sam@example.com')
    expectError(email(), null)

    await user.type(subject(), '{Backspace}')
    expectError(subject(), 'Enter at least 5 characters.')
    expectError(email(), null)

    await user.clear(subject())
    await user.click(subject())
    await user.paste('x'.repeat(81))
    expectError(subject(), 'Use 80 characters or fewer.')
    await user.click(submit())
    expect(subject()).toHaveFocus()

    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
    expect(submit()).toBeEnabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('sends trimmed values once, then clears the form and reports success', async () => {
    const user = setup()
    await user.type(subject(), '  Screen flickers  ')
    await user.type(email(), '  sam@example.com  ')
    await user.selectOptions(priority(), 'high')
    await user.click(submit())

    expect(createTicket).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(submit()).toHaveTextContent('Creating…')
    expect(submit()).toBeDisabled()
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    await user.type(subject(), '{Enter}')
    expect(createTicket).toHaveBeenCalledTimes(1)

    await requests[0].resolve(makeTicket())
    expectValues('', '', 'normal')
    expectError(subject(), null)
    expectError(email(), null)
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(submit()).toHaveTextContent('Create ticket')
    expect(submit()).toBeEnabled()
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it('keeps the input after a failure and succeeds on a second try', async () => {
    const user = setup()
    await fill(user)
    await user.click(submit())
    await requests[0].reject()

    expectValues('Screen flickers', 'sam@example.com', 'high')
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(submit()).toBeEnabled()
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(submit()).toBeDisabled()

    await requests[1].resolve(makeTicket())
    expectValues('', '', 'normal')
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it('drops an old result message when the next submit is invalid or pending', async () => {
    const user = setup()
    await fill(user)
    await user.click(submit())
    await requests[0].resolve(makeTicket())
    expect(screen.getByRole('status')).toBeInTheDocument()

    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expectError(subject(), 'Enter at least 5 characters.')
    expect(createTicket).toHaveBeenCalledTimes(1)

    await fill(user)
    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await requests[1].reject()
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await user.clear(email())
    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectError(email(), 'Enter a valid email address.')
  })

  // BUG: fields stay editable while saving, and success then wipes whatever was typed.
  // Either locking the field or keeping the new text would satisfy this.
  knownBug('BUG: does not silently discard text typed while saving', async () => {
    const user = setup()
    await fill(user)
    await user.click(submit())
    await user.clear(subject())
    await user.type(subject(), 'Next problem')
    const accepted = (subject() as HTMLInputElement).value === 'Next problem'

    await requests[0].resolve(makeTicket())
    expect(!accepted || (subject() as HTMLInputElement).value === 'Next problem').toBe(true)
  })
})
