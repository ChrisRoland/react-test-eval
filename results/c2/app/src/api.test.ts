import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let api: typeof import('./api')

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  api = await import('./api')
})

afterEach(() => {
  vi.useRealTimers()
})

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

const ids = async (search: string, status: 'open' | 'closed' | 'all') =>
  (await settle(api.fetchTickets({ search, status }))).map((t) => t.id)

describe('fetchTickets', () => {
  it('filters by status', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('matches subjects without regard to case, combined with status', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await ids('PASSWORD', 'open')).toEqual(['t2'])
    expect(await ids('nothing like this', 'all')).toEqual([])
  })
})

describe('createTicket and closeTicket', () => {
  it('creates an open ticket, then closes it, leaving the others alone', async () => {
    const created = await settle(
      api.createTicket({ subject: 'Screen flickers', email: 'sam@example.com', priority: 'high' }),
    )
    expect(created).toMatchObject({ status: 'open', subject: 'Screen flickers' })
    expect(await ids('', 'open')).toEqual([created.id, 't1', 't2', 't3'])

    await settle(api.closeTicket(created.id))

    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual([created.id, 't4'])
  })
})
