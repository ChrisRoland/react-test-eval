import type { Ticket } from '../api'

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 'a',
    subject: 'Screen is flickering',
    email: 'sam@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-05T10:00:00Z',
    ...overrides,
  }
}

/** A promise the test settles by hand, to control when a request finishes. */
export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
