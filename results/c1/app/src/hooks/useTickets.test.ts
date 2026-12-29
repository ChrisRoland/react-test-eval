import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { tick } from '../test/timers'
import { useTickets } from './useTickets'

vi.mock('../api', () => ({ fetchTickets: vi.fn() }))

function ticket(id: string): Ticket {
  return {
    id,
    subject: id,
    email: 'a@example.com',
    priority: 'low',
    status: 'open',
    createdAt: '2026-01-01T00:00:00Z',
  }
}

function respond(list: Ticket[], ms = 100) {
  return new Promise<Ticket[]>((resolve) => setTimeout(() => resolve(list), ms))
}

function fail(ms = 100) {
  return new Promise<Ticket[]>((_, reject) => setTimeout(() => reject(new Error('no')), ms))
}

function setup() {
  return renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' as StatusFilter } },
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(fetchTickets)
    .mockReset()
    .mockImplementation(() => respond([ticket('one')]))
})
afterEach(() => void vi.useRealTimers())

describe('useTickets', () => {
  it('loads, then exposes the tickets', async () => {
    const { result } = setup()
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false, tickets: [] })
    await tick(100)
    expect(result.current).toMatchObject({ isLoading: false, tickets: [ticket('one')] })
    expect(fetchTickets).toHaveBeenCalledWith({ search: '', status: 'open' })
  })

  it('ignores a slow response for an earlier query', async () => {
    vi.mocked(fetchTickets)
      .mockImplementationOnce(() => respond([ticket('slow-old')], 500))
      .mockImplementationOnce(() => respond([ticket('fast-new')], 100))
    const { result, rerender } = setup()
    rerender({ search: 'new', status: 'open' })
    await tick(600)
    expect(result.current.tickets).toEqual([ticket('fast-new')])
    expect(result.current.isLoading).toBe(false)
  })

  it('keeps old tickets on failure, and recovers on reload', async () => {
    const { result } = setup()
    await tick(100)

    vi.mocked(fetchTickets).mockImplementationOnce(() => fail())
    act(() => result.current.reload())
    expect(result.current.isLoading).toBe(true)
    await tick(100)
    expect(result.current).toMatchObject({ hasFailed: true, tickets: [ticket('one')] })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    await tick(100)
    expect(result.current).toMatchObject({ isLoading: false, hasFailed: false })
  })

  it('updates only the matching ticket, and a reload replaces the local change', async () => {
    vi.mocked(fetchTickets).mockImplementation(() => respond([ticket('one'), ticket('two')]))
    const { result } = setup()
    await tick(100)

    act(() => result.current.updateTicket({ ...ticket('two'), status: 'closed' }))
    expect(result.current.tickets.map((t) => t.status)).toEqual(['open', 'closed'])
    act(() => result.current.updateTicket(ticket('unknown')))
    expect(result.current.tickets).toHaveLength(2)

    act(() => result.current.reload())
    await tick(100)
    expect(result.current.tickets.map((t) => t.status)).toEqual(['open', 'open'])
  })
})
