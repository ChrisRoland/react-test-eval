import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The ticket store is module state, so each test imports a fresh copy.
let api: typeof import('./api')

beforeEach(async () => {
  vi.resetModules()
  api = await import('./api')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

async function settle<T>(promise: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

async function ids(search = '', status: 'open' | 'closed' | 'all' = 'all') {
  const tickets = await settle(api.fetchTickets({ search, status }))
  return tickets.map((ticket) => ticket.id)
}

describe('fetchTickets', () => {
  it.each([
    ['all', ['t1', 't2', 't3', 't4']],
    ['open', ['t1', 't2', 't3']],
    ['closed', ['t4']],
  ] as const)('filters by status "%s"', async (status, expected) => {
    expect(await ids('', status)).toEqual(expected)
  })

  it('matches part of the subject, ignoring case', async () => {
    expect(await ids('PASSWORD')).toEqual(['t2', 't4'])
  })

  it('combines the search and status filters', async () => {
    expect(await ids('password', 'open')).toEqual(['t2'])
  })

  it('does not search the email address', async () => {
    expect(await ids('example.com')).toEqual([])
  })

  it('resolves only after 300ms', async () => {
    const onResolve = vi.fn()
    void api.fetchTickets({ search: '', status: 'all' }).then(onResolve)

    await vi.advanceTimersByTimeAsync(299)
    expect(onResolve).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(onResolve).toHaveBeenCalledOnce()
  })
})

describe('createTicket', () => {
  it('returns an open ticket and stores it first', async () => {
    const input = { subject: 'Screen flickers', email: 'sam@example.com', priority: 'high' } as const

    const created = await settle(api.createTicket(input))

    expect(created).toEqual({
      ...input,
      id: expect.any(String),
      status: 'open',
      createdAt: '2026-12-01T12:00:00.300Z',
    })
    expect(await ids()).toEqual([created.id, 't1', 't2', 't3', 't4'])
  })
})

describe('closeTicket', () => {
  it('closes only the matching ticket', async () => {
    await settle(api.closeTicket('t2'))

    expect(await ids('', 'open')).toEqual(['t1', 't3'])
    expect(await ids('', 'closed')).toEqual(['t2', 't4'])
  })

  it('leaves the tickets alone for an unknown id', async () => {
    await settle(api.closeTicket('missing'))

    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
  })
})
