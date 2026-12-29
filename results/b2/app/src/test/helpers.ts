import type { Ticket } from '../api'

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

/** A promise the test settles by hand, to control when a request finishes. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}
