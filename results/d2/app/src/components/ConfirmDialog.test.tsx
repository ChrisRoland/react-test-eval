import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { knownBug } from '../test/knownBug'
import { ConfirmDialog } from './ConfirmDialog'

function Harness({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open
      </button>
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
      <button type="button">After</button>
    </>
  )
}

async function open() {
  const user = userEvent.setup()
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <StrictMode>
      <Harness onConfirm={onConfirm} onCancel={onCancel} />
    </StrictMode>,
  )
  const opener = screen.getByRole('button', { name: 'Open' })
  await user.click(opener)
  return { user, onConfirm, onCancel, opener }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('is a named, described modal with focus on Cancel', async () => {
    const { onConfirm, onCancel } = await open()
    const dialog = screen.getByRole('dialog', { name: 'Delete it?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(button('Cancel')).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('keeps Tab and Shift+Tab inside', async () => {
    const { user } = await open()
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
    'cancels with %j and returns focus, and can be reopened',
    async (key) => {
      const { user, onConfirm, onCancel, opener } = await open()

      await user.keyboard(key)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(onCancel).toHaveBeenCalledTimes(1)
      expect(onConfirm).not.toHaveBeenCalled()
      expect(opener).toHaveFocus()

      await user.keyboard('{Enter}')
      expect(button('Cancel')).toHaveFocus()
    },
  )

  it('confirms once with the keyboard', async () => {
    const { user, onConfirm, onCancel } = await open()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  describe('known bugs', () => {
    knownBug('still cancels with Escape after a click on the dialog text', async () => {
      const { user, onCancel } = await open()
      await user.click(screen.getByText('This cannot be undone'))
      await user.keyboard('{Escape}')
      expect(onCancel).toHaveBeenCalledTimes(1)
    })

    knownBug('still traps Tab after a click on the dialog text', async () => {
      const { user } = await open()
      await user.click(screen.getByText('This cannot be undone'))
      await user.tab()
      expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    })
  })
})
