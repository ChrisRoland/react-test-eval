import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred } from '../test/deferred'
import { makeTicket } from '../test/makeTicket'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')

const createMock = vi.mocked(createTicket)

beforeEach(() => {
  vi.resetAllMocks()
  createMock.mockResolvedValue(makeTicket())
})

function setup() {
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<NewTicketForm onCreated={onCreated} />)
  return {
    user,
    onCreated,
    subject: screen.getByLabelText('Subject'),
    email: screen.getByLabelText('Customer email'),
    priority: screen.getByLabelText('Priority'),
    submit: screen.getByRole('button', { name: 'Create ticket' }),
  }
}

async function fillValid({ user, subject, email }: ReturnType<typeof setup>) {
  await user.type(subject, 'Screen flickers')
  await user.type(email, 'sam@example.com')
}

describe('NewTicketForm', () => {
  it('starts empty with normal priority and no errors', () => {
    const { subject, email, priority } = setup()

    expect(screen.getByRole('form', { name: 'New ticket' })).toBeInTheDocument()
    expect(subject).toHaveValue('')
    expect(email).toHaveValue('')
    expect(priority).toHaveValue('normal')
    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(email).toHaveAttribute('aria-invalid', 'false')
  })

  it('does not show errors before the first submit', async () => {
    const { user, subject } = setup()

    await user.type(subject, 'ab')

    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('shows all errors and focuses the subject', async () => {
    const { user, submit, subject, email } = setup()

    await user.click(submit)

    expect(subject).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(subject).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Enter a valid email address.')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(subject).toHaveFocus()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('focuses the email when it is the only invalid field', async () => {
    const { user, submit, subject, email } = setup()
    await user.type(subject, 'Screen flickers')

    await user.click(submit)

    expect(email).toHaveFocus()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('clears an error as soon as the field is fixed', async () => {
    const { user, submit, subject } = setup()
    await user.click(submit)

    await user.type(subject, 'Screen flickers')

    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('submits trimmed values, then resets and reports success', async () => {
    const { user, subject, email, priority, submit, onCreated } = setup()
    await user.type(subject, '  Screen flickers  ')
    await user.type(email, 'sam@example.com')
    await user.selectOptions(priority, 'high')

    await user.click(submit)

    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject).toHaveValue('')
    expect(email).toHaveValue('')
    expect(priority).toHaveValue('normal')
    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(onCreated).toHaveBeenCalledOnce()
  })

  it('blocks a second submit while saving', async () => {
    const pending = deferred<Ticket>()
    createMock.mockReturnValue(pending.promise)
    const form = setup()
    await fillValid(form)

    await form.user.click(form.submit)

    expect(form.submit).toBeDisabled()
    expect(form.submit).toHaveTextContent('Creating…')
    await form.user.type(form.subject, '{Enter}')
    expect(createMock).toHaveBeenCalledOnce()
    expect(form.onCreated).not.toHaveBeenCalled()
  })

  it('keeps the values and allows a retry after a failure', async () => {
    createMock.mockRejectedValueOnce(new Error('offline'))
    const form = setup()
    await fillValid(form)

    await form.user.click(form.submit)

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(form.subject).toHaveValue('Screen flickers')
    expect(form.email).toHaveValue('sam@example.com')
    expect(form.submit).toBeEnabled()
    expect(form.onCreated).not.toHaveBeenCalled()

    await form.user.click(form.submit)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(form.onCreated).toHaveBeenCalledOnce()
  })

  it('removes the success message after an invalid submit', async () => {
    const form = setup()
    await fillValid(form)
    await form.user.click(form.submit)

    await form.user.click(form.submit)

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
