import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { advance, rejectAfter, restoreClock, setupUser, useFakeClock } from '../test/timers'
import { NewTicketForm } from './NewTicketForm'

const onCreated = vi.fn()

beforeEach(() => {
  useFakeClock()
  onCreated.mockClear()
})
afterEach(() => {
  vi.restoreAllMocks()
  restoreClock()
})

const subject = () => screen.getByLabelText('Subject')
const email = () => screen.getByLabelText('Customer email')
const priority = () => screen.getByLabelText('Priority')
const submit = () => screen.getByRole('button', { name: /creat/i })

function setup() {
  render(<NewTicketForm onCreated={onCreated} />)
  return setupUser()
}

async function fill(user: ReturnType<typeof setupUser>) {
  await user.type(subject(), '  Screen flickers  ')
  await user.type(email(), 'sam@example.com')
  await user.selectOptions(priority(), 'high')
}

describe('NewTicketForm', () => {
  it('shows no errors before the first submit', async () => {
    const user = setup()
    await user.type(subject(), 'ab')
    await user.tab()
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(screen.queryByText(/at least 5/)).not.toBeInTheDocument()
  })

  it('focuses each invalid field in turn and clears errors as they are fixed', async () => {
    const create = vi.spyOn(api, 'createTicket')
    const user = setup()
    await user.click(submit())
    expect(subject()).toHaveFocus()
    expect(subject()).toHaveAccessibleDescription('Enter at least 5 characters.')
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.')

    await user.type(subject(), 'Screen flickers')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')
    expect(email()).toHaveAttribute('aria-invalid', 'true')

    await user.click(submit())
    expect(email()).toHaveFocus()
    expect(create).not.toHaveBeenCalled()
  })

  it('saves trimmed values, resets, and starts the next ticket clean', async () => {
    const create = vi.spyOn(api, 'createTicket')
    const user = setup()
    await fill(user)
    await user.click(submit())
    expect(submit()).toBeDisabled()
    expect(submit()).toHaveTextContent('Creating…')
    await advance(300)

    expect(create).toHaveBeenCalledExactlyOnceWith({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'high',
    })
    expect(onCreated).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
    expect(subject()).toHaveValue('')
    expect(email()).toHaveValue('')
    expect(priority()).toHaveValue('normal')
    expect(subject()).toHaveAttribute('aria-invalid', 'false')

    await user.click(submit())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(subject()).toHaveAttribute('aria-invalid', 'true')
  })

  it('creates only one ticket if submitted again while saving', async () => {
    const create = vi.spyOn(api, 'createTicket')
    const user = setup()
    await fill(user)
    await user.click(submit())
    await user.click(submit())
    await user.type(email(), '{Enter}')
    await advance(1000)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('keeps what was typed after a failure so it can be retried', async () => {
    vi.spyOn(api, 'createTicket').mockImplementationOnce(() => rejectAfter(300))
    const user = setup()
    await fill(user)
    await user.click(submit())
    await advance(300)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the ticket.')
    expect(subject()).toHaveValue('  Screen flickers  ')
    expect(priority()).toHaveValue('high')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submit())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await advance(300)
    expect(screen.getByRole('status')).toHaveTextContent('Ticket created.')
  })

  // BUG: fields stay editable while saving, and success then wipes them.
  it.fails('does not erase a next ticket typed while the first is saving', async () => {
    const user = setup()
    await fill(user)
    await user.click(submit())
    await user.clear(subject())
    await user.type(subject(), 'Second problem')
    await advance(300)
    expect(subject()).toHaveValue('Second problem')
  })
})
