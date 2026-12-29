import { act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, vi } from 'vitest'
import type { Ticket } from '../api'

/**
 * A test for behaviour the app currently gets wrong. It passes while the bug
 * exists and starts failing once it is fixed; then change it to a plain `it`.
 * Run `SHOW_BUGS=1 npm test` to see how each one fails today.
 */
export const knownBug = process.env.SHOW_BUGS ? it : it.fails

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 't1',
    subject: 'Printer offline',
    email: 'ada@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-03T12:00:00Z',
    ...overrides,
  }
}

/** A promise that the test settles by hand, inside act. */
export function deferred<T = void>() {
  let resolvePromise!: (value: T) => void
  let rejectPromise!: (reason: Error) => void
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })
  return {
    promise,
    resolve: (value: T) => act(async () => resolvePromise(value)),
    reject: () => act(async () => rejectPromise(new Error('request failed'))),
  }
}

/** Fake timers that work with user-event and Testing Library. */
export function setupUserWithFakeTimers() {
  vi.useFakeTimers()
  // Testing Library only detects fake timers through a `jest` global.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
}

export function advance(ms: number) {
  return act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
