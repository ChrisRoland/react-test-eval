import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type Ticket } from '../api'
import { useTickets } from './useTickets'

vi.mock('../api', () => ({ fetchTickets: vi.fn() }))

const fetchMock = vi.mocked(fetchTickets)

const first: Ticket = {
  id: '1',
  subject: 'First',
  email: 'a@example.com',
  priority: 'low',
  status: 'open',
  createdAt: '2026-01-01T00:00:00Z',
}
const second: Ticket = { ...first, id: '2', subject: 'Second' }

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue([first, second])
})

function setup() {
  return renderHook(({ search }) => useTickets(search, 'open'), {
    initialProps: { search: '' },
  })
}

async function setupLoaded() {
  const hook = setup()
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
  return hook
}

describe('useTickets', () => {
  it('loads tickets for the query', async () => {
    const { result } = setup()
    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.tickets).toEqual([first, second])
    expect(fetchMock).toHaveBeenCalledWith({ search: '', status: 'open' })
  })

  it('reports a failed load and recovers on reload', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { result } = await setupLoaded()
    expect(result.current.hasFailed).toBe(true)

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.tickets).toEqual([first, second])
    expect(result.current.hasFailed).toBe(false)
  })

  it('keeps earlier tickets when a later load fails', async () => {
    const { result } = await setupLoaded()
    fetchMock.mockRejectedValueOnce(new Error('offline'))

    act(() => result.current.reload())

    await waitFor(() => expect(result.current.hasFailed).toBe(true))
    expect(result.current.tickets).toEqual([first, second])
  })

  it.each(['resolves', 'rejects'])('ignores a stale request that %s late', async (outcome) => {
    let finishStale!: () => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve, reject) => {
        finishStale = () =>
          outcome === 'resolves' ? resolve([first]) : reject(new Error('late'))
      }),
    )
    fetchMock.mockResolvedValueOnce([second])
    const { result, rerender } = setup()

    rerender({ search: 'sec' })
    await waitFor(() => expect(result.current.tickets).toEqual([second]))
    await act(async () => finishStale())

    expect(result.current).toMatchObject({
      tickets: [second],
      isLoading: false,
      hasFailed: false,
    })
  })

  it('replaces the matching ticket on update', async () => {
    const { result } = await setupLoaded()

    act(() => result.current.updateTicket({ ...second, status: 'closed' }))

    expect(result.current.tickets).toEqual([first, { ...second, status: 'closed' }])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
