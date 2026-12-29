import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The API keeps its data in module state, so each test gets a fresh copy.
let api: typeof import('./api')

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers()
  api = await import('./api')
})

afterEach(() => {
  vi.useRealTimers()
})

async function run<T>(promise: Promise<T>) {
  await vi.advanceTimersByTimeAsync(300)
  return promise
}

async function ids(search = '', status: 'open' | 'closed' | 'all' = 'all') {
  const tickets = await run(api.fetchTickets({ search, status }))
  return tickets.map((ticket) => ticket.id)
}

describe('api', () => {
  it('filters by status', async () => {
    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])
    expect(await ids('', 'all')).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('searches subjects without regard to case, combined with status', async () => {
    expect(await ids('PASSWORD')).toEqual(['t2', 't4'])
    expect(await ids('password', 'open')).toEqual(['t2'])
    expect(await ids('no such thing')).toEqual([])
  })

  it('does not answer before its delay has passed', async () => {
    const settled = vi.fn()
    void api.fetchTickets({ search: '', status: 'all' }).then(settled)

    await vi.advanceTimersByTimeAsync(299)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledOnce()
  })

  it('creates an open ticket, then closes it, updating each filter at each step', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const created = await run(
      api.createTicket({ subject: 'Screen flickers', email: 'a@example.com', priority: 'high' }),
    )

    expect(created).toMatchObject({ subject: 'Screen flickers', status: 'open' })
    expect(created.createdAt).toBe('2026-12-01T10:00:00.300Z')
    expect(await ids('', 'open')).toEqual([created.id, 't1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual(['t4'])

    await run(api.closeTicket(created.id))

    expect(await ids('', 'open')).toEqual(['t1', 't2', 't3'])
    expect(await ids('', 'closed')).toEqual([created.id, 't4'])
    expect(await ids('flickers', 'all')).toEqual([created.id])
  })
})
