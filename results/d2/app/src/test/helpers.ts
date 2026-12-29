import { act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, vi, type Mock } from 'vitest'
import type { Ticket } from '../api'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Fake timers plus a user whose actions take no time, so tests control every millisecond. */
export function setupUser() {
  vi.useFakeTimers()
  const advance = (ms: number) => {
    vi.advanceTimersByTime(ms)
  }
  // Testing Library only advances fake timers itself if it finds a `jest` global.
  vi.stubGlobal('jest', { advanceTimersByTime: advance })
  return userEvent.setup({ advanceTimers: advance })
}

export async function pause(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

/** Makes a mocked request stay pending until the test settles it. */
export function holdRequests<Args extends unknown[], Result>(
  mock: Mock<(...args: Args) => Promise<Result>>,
) {
  const requests: {
    args: Args
    succeed: (result: Result) => Promise<void>
    fail: () => Promise<void>
  }[] = []

  mock.mockImplementation(
    (...args) =>
      new Promise<Result>((resolve, reject) => {
        requests.push({
          args,
          succeed: async (result) => {
            await act(async () => resolve(result))
          },
          fail: async () => {
            await act(async () => reject(new Error('Network error')))
          },
        })
      }),
  )

  return requests
}

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 't1',
    subject: 'Printer offline',
    email: 'ada@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-03T09:15:00Z',
    ...overrides,
  }
}
