import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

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
          description="This cannot be undone"
          confirmLabel="Delete"
          onConfirm={() => {
            onConfirm()
            setIsOpen(false)
          }}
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

async function open() {
  onConfirm.mockClear()
  onCancel.mockClear()
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole('button', { name: 'Open' }))
  return user
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is a modal dialog named by its title and described by its text', async () => {
    await open()
    const dialog = screen.getByRole('dialog', { name: 'Delete it?' })

    expect(dialog).toHaveAccessibleDescription('This cannot be undone')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('starts with focus on Cancel', async () => {
    await open()
    expect(button('Cancel')).toHaveFocus()
  })

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const user = await open()

    await user.tab()
    expect(button('Delete')).toHaveFocus()
    await user.tab()
    expect(button('Cancel')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('Delete')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('Cancel')).toHaveFocus()
  })

  it.each([
    ['Escape', '{Escape}'],
    ['Enter on Cancel', '{Enter}'],
  ])('cancels with %s and returns focus to the opener', async (_, keys) => {
    const user = await open()

    await user.keyboard(keys)

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Open')).toHaveFocus()
  })

  it('confirms with the keyboard', async () => {
    const user = await open()

    await user.tab()
    await user.keyboard('{Enter}')

    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
  })

  // KNOWN BUG, requirement 10: the click moves focus to <body>, outside the key handler.
  // Change `it.fails` back to `it` once fixed.
  it.fails('still cancels with Escape after the dialog text is clicked', async () => {
    const user = await open()

    await user.click(screen.getByText('This cannot be undone'))
    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledOnce()
  })
})
