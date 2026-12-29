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
      <button onClick={() => setIsOpen(true)}>Open dialog</button>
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

async function open() {
  onConfirm.mockClear()
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole('button', { name: 'Open dialog' }))
  return user
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is named and described, and starts on the safe choice', async () => {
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
    expect(button('Open dialog')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('returns focus to the opener on Cancel, every time', async () => {
    const user = await open()
    await user.click(button('Cancel'))
    expect(button('Open dialog')).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(button('Cancel')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Open dialog')).toHaveFocus()
  })

  it('confirms once from the keyboard', async () => {
    const user = await open()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  // BUG: key handling lives on the dialog, so it stops once focus leaves it.
  it.fails('BUG: still closes on Escape after a click on the backdrop', async () => {
    const user = await open()
    await user.click(screen.getByRole('dialog').parentElement!)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.fails('BUG: keeps Tab inside the dialog after a click on the backdrop', async () => {
    const user = await open()
    await user.click(screen.getByRole('dialog').parentElement!)
    await user.tab()
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
