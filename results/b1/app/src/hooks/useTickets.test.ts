import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { useTickets } from './useTickets'

vi.mock('../api', () => ({ fetchTickets: vi.fn() }))

let requests: ReturnType<typeof deferred<Ticket[]>>[]

beforeEach(() => {
  requests = []
  vi.mocked(fetchTickets).mockReset().mockImplementation(() => {
    const request = deferred<Ticket[]>()
    requests.push(request)
    return request.promise
  })
})

const first = makeTicket({ id: '1' })
const second = makeTicket({ id: '2' })

const setup = () =>
  renderHook(({ search, status }) => useTickets(search, status), {
    initialProps: { search: '', status: 'open' as StatusFilter },
  })
const resolve = (index: number, tickets: Ticket[]) =>
  act(async () => requests[index].resolve(tickets))
const reject = (index: number) => act(async () => requests[index].reject(new Error('offline')))

describe('useTickets', () => {
  it('loads with the given query', async () => {
    const { result } = setup()
    expect(fetchTickets).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })

    await resolve(0, [first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false })
  })

  it('keeps earlier results while loading a new query', async () => {
    const { result, rerender } = setup()
    await resolve(0, [first])
    rerender({ search: 'x', status: 'all' })

    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'x', status: 'all' })
    expect(result.current).toMatchObject({ tickets: [first], isLoading: true })
  })

  it.each(['succeeds', 'fails'])('ignores an earlier request that %s late', async (outcome) => {
    const { result, rerender } = setup()
    rerender({ search: 'x', status: 'open' })
    await resolve(1, [second])
    await (outcome === 'succeeds' ? resolve(0, [first]) : reject(0))

    expect(result.current).toMatchObject({ tickets: [second], isLoading: false, hasFailed: false })
  })

  it('reports a failure and recovers on reload', async () => {
    const { result } = setup()
    await reject(0)
    expect(result.current).toMatchObject({ isLoading: false, hasFailed: true })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })

    await resolve(1, [first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false, hasFailed: false })
  })

  it('replaces only the matching ticket on update', async () => {
    const { result } = setup()
    await resolve(0, [first, second])
    act(() => result.current.updateTicket({ ...second, status: 'closed' }))

    expect(result.current.tickets).toEqual([first, { ...second, status: 'closed' }])
  })

  // KNOWN BUG (requirement 4): going back to the previous query before the
  // next one finishes matches the old result, so the new request is not shown.
  it.fails('is loading again when the query returns to the previous one', async () => {
    const { result, rerender } = setup()
    await resolve(0, [first])
    rerender({ search: '', status: 'closed' })
    rerender({ search: '', status: 'open' })

    expect(fetchTickets).toHaveBeenCalledTimes(3)
    expect(result.current.isLoading).toBe(true)
  })
})
