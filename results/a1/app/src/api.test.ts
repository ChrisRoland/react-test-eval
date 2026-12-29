import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let api: typeof import('./api')

beforeEach(async () => {
  // The module holds the ticket list, so load a fresh copy for each test.
  vi.resetModules()
  vi.useFakeTimers()
  api = await import('./api')
})

afterEach(() => {
  vi.useRealTimers()
})

async function settle<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

const fetchIds = async (search: string, status: 'open' | 'closed' | 'all') =>
  (await settle(api.fetchTickets({ search, status }))).map((ticket) => ticket.id)

describe('api', () => {
  it('filters by status', async () => {
    expect(await fetchIds('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await fetchIds('', 'closed')).toEqual(['t4'])
    expect(await fetchIds('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('searches subjects without regard to case', async () => {
    expect(await fetchIds('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await fetchIds('password', 'open')).toEqual(['t2'])
    expect(await fetchIds('nothing matches', 'all')).toEqual([])
  })

  it('creates an open ticket at the top of the list', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const input = { subject: 'New problem', email: 'n@example.com', priority: 'high' as const }

    const created = await settle(api.createTicket(input))

    expect(created).toMatchObject({ ...input, status: 'open' })
    expect(created.id).toBeTruthy()
    expect(created.createdAt).toBe('2026-12-01T10:00:00.300Z')
    expect((await fetchIds('', 'all'))[0]).toBe(created.id)
  })

  it('closes only the requested ticket', async () => {
    await settle(api.closeTicket('t2'))

    expect(await fetchIds('', 'open')).toEqual(['t1', 't3'])
    expect(await fetchIds('', 'closed')).toEqual(['t2', 't4'])
  })
})
