import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatusFilter, Ticket } from '../api'
import { advance, rejectAfter, restoreClock, useFakeClock } from '../test/timers'

let api: typeof import('../api')
let useTickets: typeof import('./useTickets').useTickets

beforeEach(async () => {
  useFakeClock()
  vi.resetModules()
  api = await import('../api')
  ;({ useTickets } = await import('./useTickets'))
})

afterEach(() => {
  vi.restoreAllMocks()
  restoreClock()
})

const render = () =>
  renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' as StatusFilter } },
  )

const ids = (tickets: Ticket[]) => tickets.map((t) => t.id)

describe('useTickets', () => {
  it('loads, then keeps the old list while loading a new query', async () => {
    const { result, rerender } = render()
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false, tickets: [] })
    await advance(300)
    expect(result.current.isLoading).toBe(false)
    expect(ids(result.current.tickets)).toEqual(['t1', 't2', 't3'])

    rerender({ search: '', status: 'closed' })
    expect(result.current.isLoading).toBe(true)
    expect(result.current.tickets).toHaveLength(3)
    await advance(300)
    expect(ids(result.current.tickets)).toEqual(['t4'])
  })

  it('ignores a slow response for a query that has been replaced', async () => {
    const fetch = vi
      .spyOn(api, 'fetchTickets')
      .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve([]), 1000)))
    const { result, rerender } = render()
    rerender({ search: 'password', status: 'open' })
    await advance(1000)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(ids(result.current.tickets)).toEqual(['t2'])
  })

  it('recovers from a failure on reload', async () => {
    vi.spyOn(api, 'fetchTickets').mockImplementationOnce(() => rejectAfter(300))
    const { result } = render()
    await advance(300)
    expect(result.current).toMatchObject({ isLoading: false, hasFailed: true })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    await advance(300)
    expect(result.current.hasFailed).toBe(false)
    expect(result.current.tickets).toHaveLength(3)
  })

  it('updates one ticket in place, and a reload then shows server data', async () => {
    const { result } = render()
    await advance(300)
    const [first] = result.current.tickets

    act(() => result.current.updateTicket({ ...first, subject: 'Edited' }))
    expect(result.current.tickets[0].subject).toBe('Edited')
    expect(ids(result.current.tickets)).toEqual(['t1', 't2', 't3'])

    act(() => result.current.reload())
    await advance(300)
    expect(result.current.tickets[0].subject).toBe(first.subject)
  })
})
