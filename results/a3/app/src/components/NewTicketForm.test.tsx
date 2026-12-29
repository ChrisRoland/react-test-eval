import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api')
const createMock = vi.mocked(createTicket)

beforeEach(() => {
  vi.resetAllMocks()
})

function setup() {
  const user = userEvent.setup()
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return {
    user,
    onCreated,
    subject: screen.getByRole('textbox', { name: 'Subject' }),
    email: screen.getByRole('textbox', { name: 'Customer email' }),
    priority: screen.getByRole('combobox', { name: 'Priority' }),
    submit: screen.getByRole('button', { name: 'Create ticket' }),
  }
}

async function fillAndSubmit(form: ReturnType<typeof setup>) {
  await form.user.type(form.subject, '  Broken keyboard  ')
  await form.user.type(form.email, 'sam@example.com')
  await form.user.selectOptions(form.priority, 'high')
  await form.user.click(form.submit)
}

describe('NewTicketForm', () => {
  it('starts empty with normal priority and no errors', () => {
    const { subject, email, priority } = setup()
    expect(subject).toHaveValue('')
    expect(email).toHaveValue('')
    expect(priority).toHaveValue('normal')
    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(email).toHaveAttribute('aria-invalid', 'false')
  })

  it('shows errors on submit and focuses the subject', async () => {
    const { user, subject, email, submit } = setup()

    await user.click(submit)

    expect(subject).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email).toHaveAccessibleDescription('Enter a valid email address.')
    expect(subject).toHaveAttribute('aria-invalid', 'true')
    expect(subject).toHaveFocus()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('focuses the email when it is the only invalid field', async () => {
    const { user, subject, email, submit } = setup()
    await user.type(subject, 'Broken keyboard')

    await user.click(submit)

    expect(email).toHaveFocus()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('clears an error as soon as the field is fixed', async () => {
    const { user, subject, submit } = setup()
    await user.click(submit)

    await user.type(subject, 'Broken keyboard')

    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('saves trimmed values, then resets and reports success', async () => {
    const request = deferred<Ticket>()
    createMock.mockReturnValue(request.promise)
    const form = setup()

    await fillAndSubmit(form)

    expect(createMock).toHaveBeenCalledWith({
      subject: 'Broken keyboard',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(form.submit).toBeDisabled()
    expect(form.submit).toHaveTextContent('Creating…')
    expect(form.onCreated).not.toHaveBeenCalled()

    await act(async () => request.resolve(makeTicket()))

    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(form.subject).toHaveValue('')
    expect(form.email).toHaveValue('')
    expect(form.priority).toHaveValue('normal')
    expect(form.subject).toHaveAttribute('aria-invalid', 'false')
    expect(form.submit).toBeEnabled()
    expect(form.onCreated).toHaveBeenCalledTimes(1)
  })

  it('keeps the values and shows an error when saving fails', async () => {
    createMock.mockRejectedValue(new Error('offline'))
    const form = setup()

    await fillAndSubmit(form)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create the ticket.')
    expect(form.subject).toHaveValue('  Broken keyboard  ')
    expect(form.email).toHaveValue('sam@example.com')
    expect(form.submit).toBeEnabled()
    expect(form.onCreated).not.toHaveBeenCalled()
  })

  it('removes the success message after an invalid submit', async () => {
    createMock.mockResolvedValue(makeTicket())
    const form = setup()
    await fillAndSubmit(form)
    await screen.findByRole('status')

    await form.user.click(form.submit)

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
