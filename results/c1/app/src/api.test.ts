import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let api: typeof import('./api')

beforeEach(async () => {
  // Fresh ticket data for every test.
  vi.resetModules()
  vi.useFakeTimers()
  api = await import('./api')
})
afterEach(() => void vi.useRealTimers())

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

const list = (search = '', status: 'open' | 'closed' | 'all' = 'all') =>
  settle(api.fetchTickets({ search, status }))

describe('api', () => {
  it('filters by status', async () => {
    expect(await list()).toHaveLength(4)
    expect(await list('', 'open')).toHaveLength(3)
    expect(await list('', 'closed')).toHaveLength(1)
  })

  it('searches subjects without regard to case, combined with status', async () => {
    expect(await list('PASSWORD')).toHaveLength(2)
    expect((await list('password', 'open')).map((t) => t.id)).toEqual(['t2'])
    expect(await list('nothing like this')).toEqual([])
  })

  it('creates an open ticket that can then be found and closed', async () => {
    const created = await settle(
      api.createTicket({ subject: 'Monitor flickers', email: 'z@example.com', priority: 'high' }),
    )
    expect(created.status).toBe('open')
    expect(await list('flickers', 'open')).toEqual([created])

    await settle(api.closeTicket(created.id))
    expect(await list('flickers', 'open')).toEqual([])
    expect(await list('flickers', 'closed')).toEqual([{ ...created, status: 'closed' }])
    expect(await list()).toHaveLength(5)
  })

  it('leaves everything alone when closing an unknown id', async () => {
    const before = await list()
    await settle(api.closeTicket('missing'))
    expect(await list()).toEqual(before)
  })
})
