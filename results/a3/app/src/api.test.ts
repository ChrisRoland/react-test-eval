import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatusFilter } from './api'

// The module keeps tickets in memory, so each test imports a fresh copy.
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

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

const ids = async (search: string, status: StatusFilter) =>
  (await settle(api.fetchTickets({ search, status }))).map((ticket) => ticket.id)

describe('fetchTickets', () => {
  it.each([
    ['open', ['t1', 't2', 't3']],
    ['closed', ['t4']],
    ['all', ['t1', 't2', 't3', 't4']],
  ] as const)('filters by status %s', async (status, expected) => {
    expect(await ids('', status)).toEqual(expected)
  })

  it('searches subjects without regard to case', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
  })

  it('combines search and status', async () => {
    expect(await ids('password', 'closed')).toEqual(['t4'])
  })

  it('returns an empty list when nothing matches', async () => {
    expect(await ids('nothing like this', 'all')).toEqual([])
  })
})

describe('createTicket', () => {
  it('returns an open ticket and adds it to the front of the list', async () => {
    const input = { subject: 'New laptop', email: 'sam@example.com', priority: 'high' } as const

    const created = await settle(api.createTicket(input))

    expect(created).toMatchObject({ ...input, status: 'open' })
    expect(created.id).toEqual(expect.any(String))
    expect(created.createdAt).toBe('2026-12-01T12:00:00.300Z')
    expect((await ids('', 'all'))[0]).toBe(created.id)
  })
})

describe('closeTicket', () => {
  it('closes only the given ticket', async () => {
    await settle(api.closeTicket('t2'))

    expect(await ids('', 'open')).toEqual(['t1', 't3'])
    expect(await ids('', 'closed')).toEqual(['t2', 't4'])
  })

  it('leaves tickets unchanged for an unknown id', async () => {
    await settle(api.closeTicket('missing'))

    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
  })
})
