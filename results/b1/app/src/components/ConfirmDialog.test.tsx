import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

const onConfirm = vi.fn()

beforeEach(() => {
  onConfirm.mockReset()
})

function Harness() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open</button>
      {isOpen && (
        <ConfirmDialog
          title="Close this ticket?"
          description="Printer offline"
          confirmLabel="Close ticket"
          onConfirm={onConfirm}
          onCancel={() => setIsOpen(false)}
        />
      )}
      <button>Outside</button>
    </>
  )
}

/** Opens the dialog using only the keyboard. */
async function open() {
  const user = userEvent.setup()
  render(<Harness />, { reactStrictMode: true })
  await user.tab()
  await user.keyboard('{Enter}')
  return user
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is a modal dialog with a name and description', async () => {
    await open()
    const dialog = screen.getByRole('dialog', { name: 'Close this ticket?' })
    expect(dialog).toHaveAccessibleDescription('Printer offline')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('starts with focus on Cancel', async () => {
    await open()
    expect(button('Cancel')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it.each([
    ['Tab', false],
    ['Shift+Tab', true],
  ])('keeps focus inside on %s', async (_, shift) => {
    const user = await open()
    for (const name of ['Close ticket', 'Cancel', 'Close ticket']) {
      await user.tab({ shift })
      expect(button(name)).toHaveFocus()
    }
  })

  it('confirms with the keyboard', async () => {
    const user = await open()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it.each(['{Escape}', '{Enter}'])(
    'cancels with %s from Cancel and returns focus to the opener',
    async (key) => {
      const user = await open()
      await user.keyboard(key)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(button('Open')).toHaveFocus()
      expect(onConfirm).not.toHaveBeenCalled()
    },
  )

  // KNOWN BUG (requirement 10): the key handler is on the dialog, so once a
  // click on its text moves focus to the page body, Escape and Tab are missed.
  it.fails('still cancels with Escape after its text is clicked', async () => {
    const user = await open()
    await user.click(screen.getByText('Printer offline'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.fails('still keeps Tab inside after its text is clicked', async () => {
    const user = await open()
    await user.click(screen.getByText('Printer offline'))
    await user.tab()
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
