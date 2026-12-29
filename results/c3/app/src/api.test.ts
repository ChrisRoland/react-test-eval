import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatusFilter } from './api'

let api: typeof import('./api')

// The fake backend keeps its tickets in module state, so each test gets a new copy.
beforeEach(async () => {
  vi.resetModules()
  api = await import('./api')
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}
const ids = async (search: string, status: StatusFilter) =>
  (await settle(api.fetchTickets({ search, status }))).map((ticket) => ticket.id)

describe('api', () => {
  it('filters by status and by subject, ignoring case', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await ids('password', 'open')).toEqual(['t2'])
  })

  it('keeps a created ticket, and then its closing', async () => {
    const created = await settle(
      api.createTicket({ subject: 'Broken chair', email: 'sam@example.com', priority: 'high' }),
    )
    expect(created.status).toBe('open')
    expect(await ids('chair', 'open')).toEqual([created.id])

    await settle(api.closeTicket(created.id))
    expect(await ids('chair', 'open')).toEqual([])
    expect(await ids('chair', 'closed')).toEqual([created.id])
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
  })
})
