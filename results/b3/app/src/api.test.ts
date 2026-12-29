import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The module keeps tickets in memory, so each test imports a fresh copy.
let api: typeof import('./api')

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers()
  api = await import('./api')
})

afterEach(() => {
  vi.useRealTimers()
})

async function finish<T>(request: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return request
}

const ids = (tickets: { id: string }[]) => tickets.map((ticket) => ticket.id)

describe('fetchTickets', () => {
  it.each([
    ['open', ['t1', 't2', 't3']],
    ['closed', ['t4']],
    ['all', ['t1', 't2', 't3', 't4']],
  ] as const)('filters by status %s', async (status, expected) => {
    expect(ids(await finish(api.fetchTickets({ search: '', status })))).toEqual(expected)
  })

  it('searches subjects without regard to case, within the status filter', async () => {
    expect(ids(await finish(api.fetchTickets({ search: 'PASSWORD', status: 'all' })))).toEqual([
      't2',
      't4',
    ])
    expect(ids(await finish(api.fetchTickets({ search: 'password', status: 'open' })))).toEqual([
      't2',
    ])
  })

  it('returns nothing when no subject matches', async () => {
    expect(await finish(api.fetchTickets({ search: 'zzz', status: 'all' }))).toEqual([])
  })
})

describe('createTicket', () => {
  it('adds an open ticket at the top of the list', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const input = { subject: 'Screen flickers', email: 'sam@example.com', priority: 'high' } as const

    const created = await finish(api.createTicket(input))

    expect(created).toMatchObject({ ...input, status: 'open' })
    expect(created.id).toEqual(expect.any(String))
    expect(created.createdAt).toBe('2026-12-01T10:00:00.300Z')
    const all = await finish(api.fetchTickets({ search: '', status: 'all' }))
    expect(all[0]).toEqual(created)
    expect(all).toHaveLength(5)
  })
})

describe('closeTicket', () => {
  it('closes only the given ticket', async () => {
    await finish(api.closeTicket('t2'))

    const closed = await finish(api.fetchTickets({ search: '', status: 'closed' }))
    expect(ids(closed)).toEqual(['t2', 't4'])
  })
})
