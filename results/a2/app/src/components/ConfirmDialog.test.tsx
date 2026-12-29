import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

function setup() {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  const user = userEvent.setup()
  const view = render(
    <ConfirmDialog
      title="Close this ticket?"
      description="Printer offline"
      confirmLabel="Close ticket"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  )
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  const confirm = screen.getByRole('button', { name: 'Close ticket' })
  return { ...view, user, onConfirm, onCancel, cancel, confirm }
}

describe('ConfirmDialog', () => {
  it('is a modal dialog with a name and description', () => {
    setup()
    const dialog = screen.getByRole('dialog', { name: 'Close this ticket?' })

    expect(dialog).toHaveAccessibleDescription('Printer offline')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('focuses Cancel when opened', () => {
    const { cancel } = setup()

    expect(cancel).toHaveFocus()
  })

  it('calls onConfirm from the confirm button', async () => {
    const { user, confirm, onConfirm, onCancel } = setup()

    await user.click(confirm)

    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('calls onCancel from the Cancel button', async () => {
    const { user, cancel, onConfirm, onCancel } = setup()

    await user.click(cancel)

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('calls onCancel on Escape', async () => {
    const { user, onConfirm, onCancel } = setup()

    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const { user, cancel, confirm } = setup()

    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab({ shift: true })
    expect(confirm).toHaveFocus()
    await user.tab({ shift: true })
    expect(cancel).toHaveFocus()
  })

  it('returns focus to the opener when closed', () => {
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    const { unmount } = setup()

    unmount()

    expect(opener).toHaveFocus()
    opener.remove()
  })
})
