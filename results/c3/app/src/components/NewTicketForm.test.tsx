import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTicket, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/factories'
import { NewTicketForm } from './NewTicketForm'

vi.mock('../api', () => ({ createTicket: vi.fn() }))

beforeEach(() => {
  vi.mocked(createTicket).mockReset().mockResolvedValue(makeTicket())
})

function setup() {
  const user = userEvent.setup()
  const onCreated = vi.fn()
  render(<NewTicketForm onCreated={onCreated} />)
  return { user, onCreated }
}
const subject = () => screen.getByLabelText('Subject')
const email = () => screen.getByLabelText('Customer email')
const priority = () => screen.getByLabelText('Priority')
const submit = () => screen.getByRole('button', { name: /Create ticket|Creating/ })

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(subject(), 'Broken chair')
  await user.type(email(), 'sam@example.com')
}

describe('NewTicketForm', () => {
  it('stays quiet until the first submit', async () => {
    const { user } = setup()
    await user.type(subject(), 'ab')
    await user.tab()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText('Enter at least 5 characters.')).not.toBeInTheDocument()
  })

  it('walks the user through fixing each error', async () => {
    const { user } = setup()
    await user.click(submit())
    expect(subject()).toHaveFocus()
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')

    await user.type(subject(), 'Broken chair')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(email()).toHaveAttribute('aria-invalid', 'true')

    await user.click(submit())
    expect(email()).toHaveFocus()
    expect(createTicket).not.toHaveBeenCalled()

    await user.type(email(), 'sam@example.com{Enter}')
    expect(createTicket).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
  })

  it('sends trimmed values, resets, and starts the next ticket clean', async () => {
    const { user, onCreated } = setup()
    await user.type(subject(), '  Broken chair  ')
    await user.type(email(), 'sam@example.com')
    await user.selectOptions(priority(), 'high')
    await user.click(submit())

    expect(createTicket).toHaveBeenCalledWith({
      subject: 'Broken chair',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(onCreated).toHaveBeenCalledOnce()
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')

    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(subject()).toHaveAttribute('aria-invalid', 'true')
  })

  it('cannot be submitted twice while saving', async () => {
    const request = deferred<Ticket>()
    vi.mocked(createTicket).mockReturnValue(request.promise)
    const { user } = setup()
    await fill(user)
    await user.click(submit())
    expect(submit()).toBeDisabled()
    expect(submit()).toHaveTextContent('Creating…')
    await user.click(submit())
    await user.type(email(), '{Enter}')
    expect(createTicket).toHaveBeenCalledOnce()

    await act(async () => request.resolve(makeTicket()))
    expect(submit()).toBeEnabled()
  })

  it('keeps the input after a failure so a retry can succeed', async () => {
    vi.mocked(createTicket).mockRejectedValueOnce(new Error('offline'))
    const { user, onCreated } = setup()
    await fill(user)
    await user.selectOptions(priority(), 'low')
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket. Try again.')
    expect(subject()).toHaveValue('Broken chair')
    expect(email()).toHaveValue('sam@example.com')
    expect(priority()).toHaveValue('low')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(onCreated).toHaveBeenCalledOnce()
  })

  // BUG: the fields stay editable while saving, and success wipes whatever is in them.
  it.fails('does not erase text typed while the previous ticket is saving', async () => {
    const request = deferred<Ticket>()
    vi.mocked(createTicket).mockReturnValue(request.promise)
    const { user } = setup()
    await fill(user)
    await user.click(submit())
    await user.clear(subject())
    await user.type(subject(), 'Second problem')
    // Blocking input while saving would also be a fine fix, so compare with what got in.
    const typed = (subject() as HTMLInputElement).value
    await act(async () => request.resolve(makeTicket()))
    expect(subject()).toHaveValue(typed === 'Second problem' ? typed : '')
  })
})
