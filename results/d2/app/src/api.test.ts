import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Api = typeof import('./api')
let api: Api

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'))
  // The API keeps tickets in module state, so load a fresh copy for each test.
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
  (await settle(api.fetchTickets({ search, status }))).map((ticket) => ticket.id)

describe('api', () => {
  it('filters by status', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('searches subjects ignoring case, within the status', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await ids('password', 'open')).toEqual(['t2'])
    expect(await ids('no such ticket', 'all')).toEqual([])
  })

  it('creates an open ticket, then closes it, and each list reflects it', async () => {
    const created = await settle(
      api.createTicket({ subject: 'Screen flickers', email: 'a@b.com', priority: 'high' }),
    )
    expect(created).toMatchObject({
      subject: 'Screen flickers',
      email: 'a@b.com',
      priority: 'high',
      status: 'open',
      // 300 ms after the fake start time, when the simulated request finishes.
      createdAt: '2026-12-01T12:00:00.300Z',
    })
    expect(await ids('', 'open')).toEqual([created.id, 't1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])

    await settle(api.closeTicket(created.id))
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual([created.id, 't4'])
  })

  it('changes nothing when closing an unknown ticket', async () => {
    await settle(api.closeTicket('missing'))
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
  })
})
