import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { knownBug } from '../test/utils'
import { ConfirmDialog } from './ConfirmDialog'

const onConfirm = vi.fn()
const onCancel = vi.fn()

function Harness() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open</button>
      <button>Elsewhere</button>
      {isOpen && (
        <ConfirmDialog
          title="Delete it?"
          description="This cannot be undone."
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
    </>
  )
}

function setup() {
  onConfirm.mockReset()
  onCancel.mockReset()
  render(<Harness />, { wrapper: StrictMode })
  return userEvent.setup()
}

const button = (name: string) => screen.getByRole('button', { name })
const dialog = () => screen.queryByRole('dialog')

describe('ConfirmDialog', () => {
  it('is named, described, modal and starts on Cancel', async () => {
    const user = setup()
    await user.click(button('Open'))
    expect(dialog()).toHaveAccessibleName('Delete it?')
    expect(dialog()).toHaveAccessibleDescription('This cannot be undone.')
    expect(dialog()).toHaveAttribute('aria-modal', 'true')
    expect(button('Cancel')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('keeps Tab and Shift+Tab inside', async () => {
    const user = setup()
    await user.click(button('Open'))
    for (const [shift, expected] of [
      [false, 'Delete'],
      [false, 'Cancel'],
      [true, 'Delete'],
      [true, 'Cancel'],
    ] as const) {
      await user.tab({ shift })
      expect(button(expected)).toHaveFocus()
    }
  })

  it.each(['{Escape}', '{Enter}', ' '])(
    'cancels with %j and returns focus to the opener, repeatedly',
    async (key) => {
      const user = setup()
      button('Open').focus()
      for (const times of [1, 2]) {
        await user.keyboard('{Enter}')
        expect(button('Cancel')).toHaveFocus()
        await user.keyboard(key)
        expect(dialog()).not.toBeInTheDocument()
        expect(button('Open')).toHaveFocus()
        expect(onCancel).toHaveBeenCalledTimes(times)
      }
      expect(onConfirm).not.toHaveBeenCalled()
    },
  )

  it('confirms from the keyboard', async () => {
    const user = setup()
    await user.click(button('Open'))
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    expect(dialog()).not.toBeInTheDocument()
  })

  // BUG (requirement 10): key handling is on the dialog, so clicking its text moves
  // focus to the page body and the keys stop working.
  knownBug('BUG: still cancels with Escape after its text is clicked', async () => {
    const user = setup()
    await user.click(button('Open'))
    await user.click(screen.getByText('This cannot be undone.'))
    expect(dialog()).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(dialog()).not.toBeInTheDocument()
  })

  knownBug('BUG: still traps Tab after its text is clicked', async () => {
    const user = setup()
    await user.click(button('Open'))
    await user.click(screen.getByText('This cannot be undone.'))
    await user.tab()
    expect(dialog()).toContainElement(document.activeElement as HTMLElement)
  })
})
