import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/factories'
import { useTickets } from './useTickets'

vi.mock('../api', () => ({ fetchTickets: vi.fn() }))

const one = makeTicket({ id: '1' })
const two = makeTicket({ id: '2', status: 'closed' })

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

const setup = () =>
  renderHook(({ search, status }) => useTickets(search, status), {
    initialProps: { search: '', status: 'open' as StatusFilter },
  })
const succeed = (index: number, tickets: Ticket[]) =>
  act(async () => requests[index].resolve(tickets))
const fail = (index: number) => act(async () => requests[index].reject(new Error('offline')))

describe('useTickets', () => {
  it('loads with the given query', async () => {
    const { result } = setup()
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false, tickets: [] })
    expect(fetchTickets).toHaveBeenCalledWith({ search: '', status: 'open' })
    await succeed(0, [one])
    expect(result.current).toMatchObject({ isLoading: false, tickets: [one] })
  })

  it('ignores a slow response for an earlier query', async () => {
    const { result, rerender } = setup()
    rerender({ search: '', status: 'closed' })
    await succeed(1, [two])
    await succeed(0, [one])
    expect(result.current.tickets).toEqual([two])
  })

  it('ignores a late failure for an earlier query', async () => {
    const { result, rerender } = setup()
    rerender({ search: 'x', status: 'open' })
    await succeed(1, [one])
    await fail(0)
    expect(result.current).toMatchObject({ hasFailed: false, tickets: [one] })
  })

  it('recovers from a failure through reload, keeping the same query', async () => {
    const { result, rerender } = setup()
    rerender({ search: 'mon', status: 'all' })
    await fail(1)
    expect(result.current).toMatchObject({ hasFailed: true, isLoading: false })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ hasFailed: false, isLoading: true })
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'mon', status: 'all' })

    await succeed(2, [one])
    expect(result.current).toMatchObject({ hasFailed: false, tickets: [one] })
  })

  it('updates one ticket and leaves the rest, without refetching', async () => {
    const { result } = setup()
    await succeed(0, [one, two])
    act(() => result.current.updateTicket({ ...one, status: 'closed' }))
    expect(result.current.tickets).toEqual([{ ...one, status: 'closed' }, two])
    act(() => result.current.updateTicket(makeTicket({ id: 'unknown' })))
    expect(result.current.tickets).toHaveLength(2)
    expect(fetchTickets).toHaveBeenCalledTimes(1)
  })
})
