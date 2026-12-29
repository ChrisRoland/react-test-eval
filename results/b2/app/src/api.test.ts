import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The module keeps tickets in memory, so each test imports a fresh copy.
let api: typeof import('./api')

beforeEach(async () => {
  vi.resetModules()
  api = await import('./api')
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

async function finish<T>(request: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return request
}

async function ids(search: string, status: 'open' | 'closed' | 'all') {
  const tickets = await finish(api.fetchTickets({ search, status }))
  return tickets.map((ticket) => ticket.id)
}

describe('fetchTickets', () => {
  it('filters by status', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('searches subjects without regard to case', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
  })

  it('applies the search and status filter together', async () => {
    expect(await ids('password', 'open')).toEqual(['t2'])
  })

  it('returns an empty list when nothing matches', async () => {
    expect(await ids('no such ticket', 'all')).toEqual([])
  })
})

describe('createTicket', () => {
  it('adds an open ticket with an id and creation time', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const input = { subject: 'Screen flickers', email: 'sam@example.com', priority: 'high' } as const

    const created = await finish(api.createTicket(input))

    expect(created).toEqual({
      ...input,
      id: expect.any(String),
      status: 'open',
      createdAt: '2026-12-01T10:00:00.300Z',
    })
    expect(await ids('flickers', 'open')).toEqual([created.id])
  })
})

describe('closeTicket', () => {
  it('closes only the given ticket', async () => {
    await finish(api.closeTicket('t2'))

    expect(await ids('', 'open')).toEqual(['t1', 't3'])
    expect(await ids('', 'closed')).toEqual(['t2', 't4'])
  })
})
