import { act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

export function useFakeClock() {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))
  // Testing Library only advances fake timers when it finds a `jest` global.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
}

export function restoreClock() {
  vi.useRealTimers()
  vi.unstubAllGlobals()
}

export function setupUser() {
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
}

export async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

export function rejectAfter(ms: number) {
  return new Promise<never>((_, reject) => setTimeout(() => reject(new Error('network')), ms))
}
