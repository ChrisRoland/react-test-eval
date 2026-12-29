import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred } from '../test/deferred'
import { makeTicket } from '../test/makeTicket'
import { useTickets } from './useTickets'

vi.mock('../api')

const fetchMock = vi.mocked(fetchTickets)
const first = makeTicket({ id: 't1' })
const second = makeTicket({ id: 't2', subject: 'Password reset' })

beforeEach(() => {
  vi.resetAllMocks()
})

function render() {
  return renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' } },
  )
}

async function renderLoaded(tickets: Ticket[]) {
  fetchMock.mockResolvedValueOnce(tickets)
  const hook = render()
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
  return hook
}

describe('useTickets', () => {
  it('loads the tickets for the query', async () => {
    fetchMock.mockResolvedValue([first])
    const { result } = render()

    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current).toMatchObject({ tickets: [first], hasFailed: false })
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith({ search: '', status: 'open' })
  })

  it.each([
    { search: 'pass', status: 'open' },
    { search: '', status: 'closed' },
  ] as const)('fetches again when the query changes to %o', async (query) => {
    const { result, rerender } = await renderLoaded([first])
    fetchMock.mockResolvedValueOnce([second])

    rerender(query)

    expect(result.current).toMatchObject({ tickets: [first], isLoading: true })
    await waitFor(() => expect(result.current.tickets).toEqual([second]))
    expect(fetchMock).toHaveBeenLastCalledWith(query)
  })

  it('ignores a response for an outdated query', async () => {
    const stale = deferred<Ticket[]>()
    fetchMock.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([second])
    const { result, rerender } = render()

    rerender({ search: 'pass', status: 'open' })
    await waitFor(() => expect(result.current.tickets).toEqual([second]))
    await act(async () => stale.resolve([first]))

    expect(result.current).toMatchObject({ tickets: [second], isLoading: false })
  })

  it('ignores a failure for an outdated query', async () => {
    const stale = deferred<Ticket[]>()
    fetchMock.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([second])
    const { result, rerender } = render()

    rerender({ search: 'pass', status: 'open' })
    await waitFor(() => expect(result.current.tickets).toEqual([second]))
    await act(async () => stale.reject(new Error('offline')))

    expect(result.current).toMatchObject({ isLoading: false, hasFailed: false })
  })

  it('keeps the previous tickets when a fetch fails', async () => {
    const { result, rerender } = await renderLoaded([first])
    fetchMock.mockRejectedValueOnce(new Error('offline'))

    rerender({ search: 'pass', status: 'open' })

    await waitFor(() => expect(result.current.hasFailed).toBe(true))
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false })
  })

  it('recovers when reloaded after a failure', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([first])
    const { result } = render()
    await waitFor(() => expect(result.current.hasFailed).toBe(true))

    act(() => result.current.reload())

    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    await waitFor(() => expect(result.current.tickets).toEqual([first]))
    expect(result.current.hasFailed).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('replaces only the matching ticket on update, without fetching', async () => {
    const { result } = await renderLoaded([first, second])
    const updated: Ticket = { ...second, status: 'closed' }

    act(() => result.current.updateTicket(updated))

    expect(result.current.tickets).toEqual([first, updated])
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
