import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Api from './api'

// The module keeps tickets in memory, so each test imports a fresh copy.
let api: typeof Api

beforeEach(async () => {
  vi.resetModules()
  api = await import('./api')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

const ids = async (search: string, status: Api.StatusFilter) =>
  (await settle(api.fetchTickets({ search, status }))).map((ticket) => ticket.id)

describe('api', () => {
  it('filters by status', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('searches subjects without regard to case, together with the status', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await ids('password', 'open')).toEqual(['t2'])
    expect(await ids('password', 'closed')).toEqual(['t4'])
    expect(await ids('nothing like this', 'all')).toEqual([])
  })

  it('takes time to respond', async () => {
    const done = vi.fn()
    void api.fetchTickets({ search: '', status: 'all' }).then(done)
    await vi.advanceTimersByTimeAsync(299)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalled()
  })

  it('creates a ticket, then closes it, and each list follows', async () => {
    const created = await settle(
      api.createTicket({ subject: 'Screen flickers', email: 'sam@example.com', priority: 'high' }),
    )
    expect(created).toMatchObject({
      subject: 'Screen flickers',
      email: 'sam@example.com',
      priority: 'high',
      status: 'open',
    })
    expect(created.createdAt >= '2026-12-01T12:00:00').toBe(true)
    expect(await ids('', 'open')).toEqual([created.id, 't1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])

    await settle(api.closeTicket(created.id))
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual([created.id, 't4'])
  })

  it('ignores a request to close an unknown ticket', async () => {
    await settle(api.closeTicket('missing'))
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
  })
})
