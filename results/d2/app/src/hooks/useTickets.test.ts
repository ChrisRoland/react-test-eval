import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter } from '../api'
import { holdRequests, makeTicket } from '../test/helpers'
import { knownBug } from '../test/knownBug'
import { useTickets } from './useTickets'

vi.mock('../api')

const first = makeTicket({ id: '1', subject: 'First' })
const second = makeTicket({ id: '2', subject: 'Second' })

let fetches: ReturnType<typeof holdRequests<Parameters<typeof fetchTickets>, (typeof first)[]>>

beforeEach(() => {
  vi.resetAllMocks()
  fetches = holdRequests(vi.mocked(fetchTickets))
})

const render = () =>
  renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' as StatusFilter } },
  )

describe('useTickets', () => {
  it('loads, then keeps earlier results while loading the next query', async () => {
    const { result, rerender } = render()
    expect(result.current).toMatchObject({ tickets: [], isLoading: true, hasFailed: false })
    expect(fetches[0].args).toEqual([{ search: '', status: 'open' }])

    await fetches[0].succeed([first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false, hasFailed: false })

    rerender({ search: 'sec', status: 'all' })
    expect(result.current).toMatchObject({ tickets: [first], isLoading: true, hasFailed: false })
    expect(fetches[1].args).toEqual([{ search: 'sec', status: 'all' }])

    await fetches[1].succeed([second])
    expect(result.current).toMatchObject({ tickets: [second], isLoading: false })
    expect(fetches).toHaveLength(2)
  })

  it('ignores late successes and failures from earlier queries', async () => {
    const { result, rerender } = render()
    rerender({ search: 'a', status: 'open' })
    rerender({ search: 'ab', status: 'open' })

    await fetches[2].succeed([second])
    await fetches[0].succeed([first])
    expect(result.current).toMatchObject({ tickets: [second], isLoading: false })

    await fetches[1].fail()
    expect(result.current).toMatchObject({
      tickets: [second],
      isLoading: false,
      hasFailed: false,
    })
  })

  it('reports a failure, retries with reload, and recovers', async () => {
    const { result } = render()
    await fetches[0].fail()
    expect(result.current).toMatchObject({ isLoading: false, hasFailed: true })

    act(() => result.current.reload())
    expect(result.current).toMatchObject({ isLoading: true, hasFailed: false })
    expect(fetches).toHaveLength(2)

    await fetches[1].succeed([first])
    expect(result.current).toMatchObject({ tickets: [first], isLoading: false, hasFailed: false })
  })

  it('updates one ticket without refetching, and a reload replaces the update', async () => {
    const { result } = render()
    await fetches[0].succeed([first, second])

    act(() => result.current.updateTicket({ ...second, status: 'closed' }))
    expect(result.current.tickets).toEqual([first, { ...second, status: 'closed' }])
    expect(result.current.isLoading).toBe(false)
    expect(fetches).toHaveLength(1)

    act(() => result.current.updateTicket(makeTicket({ id: 'unknown' })))
    expect(result.current.tickets).toHaveLength(2)

    act(() => result.current.reload())
    await fetches[1].succeed([first])
    expect(result.current.tickets).toEqual([first])
  })

  describe('known bugs', () => {
    knownBug('is loading after switching away and back before a response', async () => {
      const { result, rerender } = render()
      await fetches[0].succeed([first])

      rerender({ search: '', status: 'closed' })
      expect(result.current.isLoading).toBe(true)

      rerender({ search: '', status: 'open' })
      expect(fetches).toHaveLength(3)
      expect(result.current.isLoading).toBe(true)
    })

    knownBug('does not show an old failure while that query is being retried', async () => {
      const { result, rerender } = render()
      await fetches[0].fail()

      rerender({ search: '', status: 'closed' })
      expect(result.current.hasFailed).toBe(false)

      rerender({ search: '', status: 'open' })
      expect(fetches).toHaveLength(3)
      expect(result.current.hasFailed).toBe(false)
    })
  })
})
