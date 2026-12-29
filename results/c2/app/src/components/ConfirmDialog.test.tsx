import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

const onConfirm = vi.fn()

function Harness() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Delete</button>
      {isOpen && (
        <ConfirmDialog
          title="Delete it?"
          description="This cannot be undone."
          confirmLabel="Yes, delete"
          onConfirm={onConfirm}
          onCancel={() => setIsOpen(false)}
        />
      )}
    </>
  )
}

async function open() {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  return user
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is named, described and focuses the safe choice', async () => {
    await open()
    const dialog = screen.getByRole('dialog', { name: 'Delete it?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.')
    expect(button('Cancel')).toHaveFocus()
  })

  it('keeps Tab and Shift+Tab inside, then Escape returns focus to the opener', async () => {
    const user = await open()
    await user.tab()
    expect(button('Yes, delete')).toHaveFocus()
    await user.tab()
    expect(button('Cancel')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('Yes, delete')).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Delete')).toHaveFocus()
  })

  it('can be cancelled, reopened and confirmed', async () => {
    onConfirm.mockClear()
    const user = await open()
    await user.click(button('Cancel'))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(button('Delete')).toHaveFocus()

    await user.click(button('Delete'))
    await user.click(button('Yes, delete'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  // BUG: the key handler sits on the dialog, so it stops working once focus leaves it.
  it.fails('still closes on Escape after a click on its text', async () => {
    const user = await open()
    await user.click(screen.getByText('This cannot be undone.'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  // BUG: same cause; Tab then reaches the page behind the modal.
  it.fails('still traps Tab after a click on its text', async () => {
    const user = await open()
    await user.click(screen.getByText('This cannot be undone.'))
    await user.tab()
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
