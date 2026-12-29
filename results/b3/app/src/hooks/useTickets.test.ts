import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/fixtures'
import { useTickets } from './useTickets'

vi.mock('../api')

let requests: ReturnType<typeof deferred<Ticket[]>>[]

beforeEach(() => {
  requests = []
  vi.mocked(fetchTickets)
    .mockReset()
    .mockImplementation(() => {
      const request = deferred<Ticket[]>()
      requests.push(request)
      return request.promise
    })
})

function setup() {
  return renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' as StatusFilter } },
  )
}

const succeed = (index: number, tickets: Ticket[]) =>
  act(async () => requests[index].resolve(tickets))
const fail = (index: number) => act(async () => requests[index].reject(new Error('offline')))

const first = makeTicket({ id: 'a' })
const second = makeTicket({ id: 'b' })

describe('useTickets', () => {
  it('loads with the given search and status', async () => {
    const { result } = setup()
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })

    await succeed(0, [first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false, hasFailed: false })
  })

  it('keeps earlier tickets while loading new ones', async () => {
    const { result, rerender } = setup()
    await succeed(0, [first])

    rerender({ search: 'x', status: 'open' })
    expect(result.current).toMatchObject({ tickets: [first], isLoading: true })

    await succeed(1, [second])
    expect(result.current).toMatchObject({ tickets: [second], isLoading: false })
  })

  it.each(['success', 'failure'])('ignores a late %s from an earlier request', async (outcome) => {
    const { result, rerender } = setup()
    rerender({ search: 'x', status: 'open' })
    await succeed(1, [second])

    await (outcome === 'success' ? succeed(0, [first]) : fail(0))

    expect(result.current).toMatchObject({ tickets: [second], isLoading: false, hasFailed: false })
  })

  it('reports a failure and recovers on reload', async () => {
    const { result } = setup()
    await fail(0)
    expect(result.current).toMatchObject({ isLoading: false, hasFailed: true })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    expect(fetchTickets).toHaveBeenCalledTimes(2)

    await succeed(1, [first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false, hasFailed: false })
  })

  it('replaces only the matching ticket on update', async () => {
    const { result } = setup()
    await succeed(0, [first, second])
    const updated = { ...second, status: 'closed' as const }

    act(() => result.current.updateTicket(updated))

    expect(result.current.tickets).toEqual([first, updated])
  })

  // KNOWN BUG (requirement 8): returning to the last loaded filter before the
  // other request finishes counts as loaded, though a new request is running.
  // Change `it.fails` to `it` once it is fixed.
  it.fails('is loading after switching the filter away and back', async () => {
    const { result, rerender } = setup()
    await succeed(0, [first])

    rerender({ search: '', status: 'closed' })
    rerender({ search: '', status: 'open' })

    expect(fetchTickets).toHaveBeenCalledTimes(3)
    expect(result.current.isLoading).toBe(true)
  })
})
