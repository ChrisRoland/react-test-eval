import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let api: typeof import('./api')

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules() // the ticket store is module state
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

  it('searches subjects without regard to case, combined with status', async () => {
    expect(await ids('PASSWORD', 'all')).toEqual(['t2', 't4'])
    expect(await ids('password', 'open')).toEqual(['t2'])
    expect(await ids('nothing like this', 'all')).toEqual([])
  })

  it('creates an open ticket and lists it first', async () => {
    const input = { subject: 'New monitor', email: 'sam@example.com', priority: 'high' as const }
    const created = await settle(api.createTicket(input))

    expect(created).toMatchObject({ ...input, status: 'open' })
    expect(created.id).toBeTruthy()
    expect((await ids('', 'open'))[0]).toBe(created.id)
  })

  it('closes only the given ticket', async () => {
    await settle(api.closeTicket('t2'))

    expect(await ids('', 'open')).toEqual(['t1', 't3'])
    expect(await ids('', 'closed')).toEqual(['t2', 't4'])
  })
})
