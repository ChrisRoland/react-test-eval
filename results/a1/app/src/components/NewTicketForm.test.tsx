import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api', () => ({ createTicket: vi.fn() }))

const createMock = vi.mocked(createTicket)
const created = {} as Ticket

beforeEach(() => {
  createMock.mockReset()
  createMock.mockResolvedValue(created)
})

function setup() {
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return {
    onCreated,
    user: userEvent.setup(),
    subject: screen.getByLabelText('Subject'),
    email: screen.getByLabelText('Customer email'),
    priority: screen.getByLabelText('Priority'),
    submit: screen.getByRole('button', { name: 'Create ticket' }),
  }
}

async function fillValid({ user, subject, email }: ReturnType<typeof setup>) {
  await user.type(subject, '  Broken screen  ')
  await user.type(email, 'a@example.com')
}

describe('NewTicketForm', () => {
  it('shows no errors before the first submit', async () => {
    const { user, subject } = setup()
    await user.type(subject, 'ab')
    expect(subject).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('shows errors and focuses the first invalid field', async () => {
    const { user, subject, email, submit, onCreated } = setup()

    await user.click(submit)

    expect(subject).toHaveFocus()
    expect(subject).toHaveAttribute('aria-invalid', 'true')
    expect(subject).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email).toHaveAccessibleDescription('Enter a valid email address.')
    expect(createMock).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('focuses the email when only it is invalid, and clears errors once fixed', async () => {
    const { user, subject, email, submit } = setup()
    await user.type(subject, 'Broken screen')

    await user.click(submit)
    expect(email).toHaveFocus()

    await user.type(email, 'a@example.com')
    expect(email).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter a valid email address.')).not.toBeInTheDocument()
  })

  it('submits trimmed values, then resets the form', async () => {
    const form = setup()
    await fillValid(form)
    await form.user.selectOptions(form.priority, 'high')

    await form.user.click(form.submit)

    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      subject: 'Broken screen',
      email: 'a@example.com',
      priority: 'high',
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Ticket created.')
    expect(form.onCreated).toHaveBeenCalledTimes(1)
    expect(form.subject).toHaveValue('')
    expect(form.email).toHaveValue('')
    expect(form.priority).toHaveValue('normal')
    expect(form.subject).toHaveAttribute('aria-invalid', 'false')
  })

  it('disables the button while saving', async () => {
    createMock.mockReturnValue(new Promise(() => {}))
    const form = setup()
    await fillValid(form)

    await form.user.click(form.submit)

    expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled()
  })

  it('keeps the values and shows an error when saving fails', async () => {
    createMock.mockRejectedValue(new Error('offline'))
    const form = setup()
    await fillValid(form)

    await form.user.click(form.submit)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not create the ticket. Try again.',
    )
    expect(form.subject).toHaveValue('  Broken screen  ')
    expect(form.submit).toBeEnabled()
    expect(form.onCreated).not.toHaveBeenCalled()
  })
})
