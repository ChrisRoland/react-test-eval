import { act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

/**
 * Fake timers that work with React Testing Library and user-event.
 * RTL only advances fake timers when it finds a `jest` global.
 */
export function setupFakeTimers() {
  vi.useFakeTimers()
  vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime.bind(vi) })
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) })
}

export function restoreTimers() {
  vi.useRealTimers()
  vi.unstubAllGlobals()
}

export async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
