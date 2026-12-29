import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type NewTicket, type Ticket } from '../api'
import { holdRequests, makeTicket } from '../test/helpers'
import { knownBug } from '../test/knownBug'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')

let creates: ReturnType<typeof holdRequests<[NewTicket], Ticket>>

beforeEach(() => {
  vi.resetAllMocks()
  creates = holdRequests(vi.mocked(createTicket))
})

const subject = () => screen.getByRole('textbox', { name: 'Subject' })
const email = () => screen.getByRole('textbox', { name: 'Customer email' })
const priority = () => screen.getByRole('combobox', { name: 'Priority' })
const submit = () => screen.getByRole('button', { name: /Create ticket|Creating…/ })

function setup() {
  const user = userEvent.setup()
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return { user, onCreated }
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), 'Screen flickers')
  await user.type(email(), 'ada@example.com')
  await user.selectOptions(priority(), 'high')
}

function expectValid(field: HTMLElement) {
  expect(field).toHaveAttribute('aria-invalid', 'false')
  expect(field).not.toHaveAttribute('aria-describedby')
  expect(field).toHaveAccessibleDescription('')
}

function expectError(field: HTMLElement, message: string) {
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAccessibleDescription(message)
  expect(screen.getByText(message)).toBeInTheDocument()
}

function expectFilled() {
  expect(subject()).toHaveValue('Screen flickers')
  expect(email()).toHaveValue('ada@example.com')
  expect(priority()).toHaveValue('high')
}

function expectCleared() {
  expect(subject()).toHaveValue('')
  expect(email()).toHaveValue('')
  expect(priority()).toHaveValue('normal')
  expectValid(subject())
  expectValid(email())
}

const noMessages = () => {
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
}

describe('NewTicketForm', () => {
  it('shows errors only after submitting, and updates them as the user types', async () => {
    const { user, onCreated } = setup()
    await user.type(subject(), 'abc')
    await user.tab()
    expectValid(subject())
    expectValid(email())

    await user.click(submit())
    expectError(subject(), 'Enter at least 5 characters.')
    expectError(email(), 'Enter a valid email address.')
    expect(subject()).toHaveFocus()

    await user.type(subject(), 'd')
    expectError(subject(), 'Enter at least 5 characters.')
    await user.type(subject(), 'e')
    expectValid(subject())
    expectError(email(), 'Enter a valid email address.')

    await user.type(email(), 'ada@example.com')
    expectValid(email())

    await user.clear(subject())
    expectError(subject(), 'Enter at least 5 characters.')
    await user.type(subject(), 'a'.repeat(81))
    expectError(subject(), 'Use 80 characters or fewer.')
    await user.type(subject(), '{Backspace}')
    expectValid(subject())

    expect(createTicket).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
    noMessages()
  })

  it('focuses the email when it is the only invalid field', async () => {
    const { user } = setup()
    await user.type(subject(), 'Screen flickers')
    await user.click(submit())
    expectValid(subject())
    expectError(email(), 'Enter a valid email address.')
    expect(email()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()
  })

  it('sends once with trimmed values, then clears and reports success', async () => {
    const { user, onCreated } = setup()
    await user.type(subject(), '  Screen flickers  ')
    await user.type(email(), '  ada@example.com  ')
    await user.selectOptions(priority(), 'high')
    await user.click(submit())

    expect(submit()).toHaveTextContent('Creating…')
    expect(submit()).toBeDisabled()
    noMessages()
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    await user.type(subject(), '{Enter}')
    expect(creates.map((request) => request.args)).toEqual([
      [{ subject: 'Screen flickers', email: 'ada@example.com', priority: 'high' }],
    ])

    await creates[0].succeed(makeTicket())
    expectCleared()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(submit()).toHaveTextContent('Create ticket')
    expect(submit()).toBeEnabled()
    expect(onCreated).toHaveBeenCalledTimes(1)

    // The next, empty submission is treated as a fresh invalid attempt.
    await user.click(submit())
    expectError(subject(), 'Enter at least 5 characters.')
    noMessages()
  })

  it('keeps the input after a failure and succeeds on retry', async () => {
    const { user, onCreated } = setup()
    await fill(user)
    await user.click(submit())
    await creates[0].fail()

    expectFilled()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(submit()).toBeEnabled()
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    noMessages()
    expect(submit()).toBeDisabled()
    expectFilled()

    await creates[1].succeed(makeTicket())
    expectCleared()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it('drops the failure message when the next attempt is invalid', async () => {
    const { user } = setup()
    await fill(user)
    await user.click(submit())
    await creates[0].fail()

    await user.clear(email())
    await user.click(submit())
    noMessages()
    expectError(email(), 'Enter a valid email address.')
    expect(email()).toHaveFocus()
    expect(createTicket).toHaveBeenCalledTimes(1)
  })

  describe('known bugs', () => {
    knownBug('keeps text typed for the next ticket while the last one saves', async () => {
      const { user } = setup()
      await fill(user)
      await user.click(submit())

      await user.clear(subject())
      await user.type(subject(), 'Keyboard is broken')
      expect(subject()).toHaveValue('Keyboard is broken')

      await creates[0].succeed(makeTicket())
      expect(subject()).toHaveValue('Keyboard is broken')
    })
  })
})
