import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, makeTicket } from '../test/helpers'
import { useTickets } from './useTickets'

vi.mock('../api')
const fetchMock = vi.mocked(fetchTickets)

beforeEach(() => {
  vi.resetAllMocks()
})

function setup() {
  return renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' } },
  )
}

async function setupLoaded(tickets: Ticket[]) {
  fetchMock.mockResolvedValueOnce(tickets)
  const hook = setup()
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
  return hook
}

describe('useTickets', () => {
  it('is loading until the request resolves', async () => {
    const request = deferred<Ticket[]>()
    fetchMock.mockReturnValue(request.promise)
    const { result } = setup()

    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })
    expect(fetchMock).toHaveBeenCalledWith({ search: '', status: 'open' })

    await act(async () => request.resolve([makeTicket()]))

    expect(result.current).toMatchObject({
      tickets: [makeTicket()],
      isLoading: false,
      hasFailed: false,
    })
  })

  it('fetches again when the query changes, keeping old tickets while loading', async () => {
    const { result, rerender } = await setupLoaded([makeTicket()])
    fetchMock.mockReturnValue(deferred<Ticket[]>().promise)

    rerender({ search: 'vpn', status: 'all' })

    expect(fetchMock).toHaveBeenLastCalledWith({ search: 'vpn', status: 'all' })
    expect(result.current).toMatchObject({ tickets: [makeTicket()], isLoading: true })
  })

  it.each(['resolves', 'rejects'])('ignores a stale request that %s late', async (outcome) => {
    const stale = deferred<Ticket[]>()
    fetchMock
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce([makeTicket({ id: 'fresh' })])
    const { result, rerender } = setup()
    rerender({ search: 'new', status: 'open' })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      if (outcome === 'resolves') stale.resolve([makeTicket({ id: 'stale' })])
      else stale.reject(new Error('late'))
    })

    expect(result.current.tickets.map((ticket) => ticket.id)).toEqual(['fresh'])
    expect(result.current.hasFailed).toBe(false)
  })

  it('reports a failure and keeps the previous tickets', async () => {
    const { result, rerender } = await setupLoaded([makeTicket()])
    fetchMock.mockRejectedValueOnce(new Error('offline'))

    rerender({ search: 'x', status: 'open' })

    await waitFor(() => expect(result.current.hasFailed).toBe(true))
    expect(result.current).toMatchObject({ tickets: [makeTicket()], isLoading: false })
  })

  it('reload retries the same query and clears the failure', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { result } = setup()
    await waitFor(() => expect(result.current.hasFailed).toBe(true))
    const retry = deferred<Ticket[]>()
    fetchMock.mockReturnValueOnce(retry.promise)

    act(() => result.current.reload())

    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenLastCalledWith({ search: '', status: 'open' })
    await act(async () => retry.resolve([makeTicket()]))
    expect(result.current).toMatchObject({ tickets: [makeTicket()], hasFailed: false })
  })

  it('updateTicket replaces only the matching ticket, without refetching', async () => {
    const other = makeTicket({ id: 'b' })
    const { result } = await setupLoaded([makeTicket(), other])

    act(() => result.current.updateTicket(makeTicket({ status: 'closed' })))

    expect(result.current.tickets).toEqual([makeTicket({ status: 'closed' }), other])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
