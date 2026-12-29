import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { knownBug } from '../test/helpers'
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
          title="Are you sure?"
          description="This cannot be undone."
          confirmLabel="Do it"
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

async function openDialog() {
  onConfirm.mockReset()
  onCancel.mockReset()
  const user = userEvent.setup()
  render(
    <StrictMode>
      <Harness />
    </StrictMode>,
  )
  await user.click(screen.getByRole('button', { name: 'Open' }))
  return user
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is a named, described modal dialog with focus on Cancel', async () => {
    await openDialog()

    const dialog = screen.getByRole('dialog', { name: 'Are you sure?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(button('Cancel')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('keeps Tab and Shift+Tab inside', async () => {
    const user = await openDialog()

    for (const [shift, name] of [
      [false, 'Do it'],
      [false, 'Cancel'],
      [true, 'Do it'],
      [true, 'Cancel'],
    ] as const) {
      await user.tab({ shift })
      expect(button(name)).toHaveFocus()
    }
  })

  it.each([
    ['Escape', '{Escape}'],
    ['Enter on Cancel', '{Enter}'],
    ['Space on Cancel', ' '],
  ])('cancels with %s and returns focus to the opener', async (_, keys) => {
    const user = await openDialog()

    await user.keyboard(keys)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(button('Open')).toHaveFocus()
  })

  it('confirms with the keyboard, then can be opened afresh', async () => {
    const user = await openDialog()

    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(button('Open'))
    expect(button('Cancel')).toHaveFocus()
  })

  knownBug('BUG: Escape still cancels after a click on the dialog text (requirement 10)', async () => {
    const user = await openDialog()

    await user.click(screen.getByText('This cannot be undone.'))
    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledOnce()
  })

  knownBug('BUG: Tab stays inside after a click on the dialog text (requirement 10)', async () => {
    const user = await openDialog()

    await user.click(screen.getByText('This cannot be undone.'))
    await user.tab()

    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
