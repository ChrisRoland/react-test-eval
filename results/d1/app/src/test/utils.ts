import { act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, vi } from 'vitest'
import type { Ticket } from '../api'

/**
 * A test for behaviour the app currently gets wrong. It passes while the bug is
 * there and fails once it is fixed; then change it to a plain `it`.
 * To see every bug's failure message, temporarily set this to `it`.
 */
export const knownBug = it.fails

// Testing Library only recognises Jest's fake timers. Exposing this shim lets
// its async helpers (and so user-event) advance Vitest's fake clock.
export function useFakeClock() {
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  vi.useFakeTimers()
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

export interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => Promise<void>
  reject: () => Promise<void>
}

/** A promise the test settles by hand; settling flushes the resulting React updates. */
export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return {
    promise,
    resolve: (value) => act(async () => resolve(value)),
    reject: () => act(async () => reject(new Error('request failed'))),
  }
}

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 'a',
    subject: 'Printer is broken',
    email: 'ada@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-03T09:15:00Z',
    ...overrides,
  }
}
