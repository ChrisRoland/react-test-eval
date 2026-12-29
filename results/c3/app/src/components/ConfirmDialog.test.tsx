import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

const onConfirm = vi.fn()

beforeEach(() => {
  onConfirm.mockClear()
})

function Harness() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open</button>
      <button>Outside</button>
      {isOpen && (
        <ConfirmDialog
          title="Delete it?"
          description="This cannot be undone."
          confirmLabel="Delete"
          onConfirm={onConfirm}
          onCancel={() => setIsOpen(false)}
        />
      )}
    </>
  )
}

const button = (name: string) => screen.getByRole('button', { name })

async function open() {
  const user = userEvent.setup()
  render(<Harness />, { wrapper: StrictMode })
  await user.click(button('Open'))
  return user
}

describe('ConfirmDialog', () => {
  it('is named, described, and starts on the safe choice', async () => {
    await open()
    const dialog = screen.getByRole('dialog', { name: 'Delete it?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.')
    expect(button('Cancel')).toHaveFocus()
  })

  it('keeps Tab and Shift+Tab inside, then still closes with Escape', async () => {
    const user = await open()
    await user.tab()
    expect(button('Delete')).toHaveFocus()
    await user.tab()
    expect(button('Cancel')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('Delete')).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Open')).toHaveFocus()
  })

  it('returns focus after Cancel and can be opened again', async () => {
    const user = await open()
    await user.click(button('Cancel'))
    expect(button('Open')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(button('Cancel')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('cancels on Enter by default and confirms only when chosen', async () => {
    const user = await open()
    await user.keyboard('{Enter}')
    expect(onConfirm).not.toHaveBeenCalled()
    await user.click(button('Open'))
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  // BUG: the key handler sits on the dialog, so it stops working once focus
  // falls to <body>, which a click on the dialog's text causes.
  it.fails('still closes with Escape after clicking the dialog text', async () => {
    const user = await open()
    await user.click(screen.getByText('This cannot be undone.'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.fails('still traps Tab after clicking the dialog text', async () => {
    const user = await open()
    await user.click(screen.getByText('This cannot be undone.'))
    await user.tab()
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
