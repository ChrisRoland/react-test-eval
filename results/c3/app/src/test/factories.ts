import type { Ticket } from '../api'

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 'a',
    subject: 'Monitor flickers',
    email: 'sam@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-03T12:00:00Z',
    ...overrides,
  }
}

export function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
