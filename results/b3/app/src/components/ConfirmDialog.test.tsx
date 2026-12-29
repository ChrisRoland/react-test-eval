import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

function setup() {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()

  function Harness() {
    const [isOpen, setIsOpen] = useState(false)
    return (
      <>
        <button onClick={() => setIsOpen(true)}>Open</button>
        {isOpen && (
          <ConfirmDialog
            title="Delete it?"
            description="This cannot be undone."
            confirmLabel="Delete"
            onConfirm={onConfirm}
            onCancel={() => {
              onCancel()
              setIsOpen(false)
            }}
          />
        )}
        <button>After</button>
      </>
    )
  }

  render(<Harness />)
  return { user: userEvent.setup(), onConfirm, onCancel }
}

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Open' }))
}

const cancel = () => screen.getByRole('button', { name: 'Cancel' })
const confirm = () => screen.getByRole('button', { name: 'Delete' })

describe('ConfirmDialog', () => {
  it('is a modal dialog named by its title and described by its text', async () => {
    const { user } = setup()
    await open(user)

    const dialog = screen.getByRole('dialog', { name: 'Delete it?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('starts with focus on Cancel', async () => {
    const { user } = setup()
    await open(user)
    expect(cancel()).toHaveFocus()
  })

  it('keeps Tab and Shift+Tab inside', async () => {
    const { user } = setup()
    await open(user)

    await user.tab()
    expect(confirm()).toHaveFocus()
    await user.tab()
    expect(cancel()).toHaveFocus()
    await user.tab({ shift: true })
    expect(confirm()).toHaveFocus()
    await user.tab({ shift: true })
    expect(cancel()).toHaveFocus()
  })

  it.each(['{Escape}', '{Enter}', ' '])(
    'cancels with %j from Cancel and returns focus to the opener',
    async (key) => {
      const { user, onCancel, onConfirm } = setup()
      await open(user)

      await user.keyboard(key)

      expect(onCancel).toHaveBeenCalledOnce()
      expect(onConfirm).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
    },
  )

  it('confirms with the keyboard', async () => {
    const { user, onConfirm, onCancel } = setup()
    await open(user)

    await user.tab()
    await user.keyboard('{Enter}')

    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
  })
})
