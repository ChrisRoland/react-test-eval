import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, knownBug, makeTicket } from '../test/helpers'
import { useTickets } from './useTickets'

vi.mock('../api', () => ({ fetchTickets: vi.fn() }))

let requests: ReturnType<typeof deferred<Ticket[]>>[]

beforeEach(() => {
  requests = []
  vi.mocked(fetchTickets).mockReset()
  vi.mocked(fetchTickets).mockImplementation(() => {
    const request = deferred<Ticket[]>()
    requests.push(request)
    return request.promise
  })
})

const openTicket = makeTicket({ id: 'open' })
const closedTicket = makeTicket({ id: 'closed', status: 'closed' })

function setup() {
  return renderHook(
    ({ search, status }: { search: string; status: StatusFilter }) => useTickets(search, status),
    { initialProps: { search: '', status: 'open' as StatusFilter } },
  )
}

type Result = ReturnType<typeof setup>['result']

function expectState(result: Result, tickets: Ticket[], isLoading: boolean, hasFailed: boolean) {
  expect(result.current.tickets).toEqual(tickets)
  expect(result.current.isLoading).toBe(isLoading)
  expect(result.current.hasFailed).toBe(hasFailed)
}

describe('useTickets', () => {
  it('loads, keeps old results while the next request runs, then replaces them', async () => {
    const { result, rerender } = setup()
    expectState(result, [], true, false)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'open' })

    await requests[0].resolve([openTicket])
    expectState(result, [openTicket], false, false)

    rerender({ search: '', status: 'closed' })
    expectState(result, [openTicket], true, false)
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'closed' })

    await requests[1].resolve([closedTicket])
    expectState(result, [closedTicket], false, false)
    expect(fetchTickets).toHaveBeenCalledTimes(2)
  })

  it('fails, retries, and recovers', async () => {
    const { result } = setup()

    await requests[0].reject()
    expectState(result, [], false, true)

    act(() => result.current.reload())
    expectState(result, [], true, false)
    expect(fetchTickets).toHaveBeenCalledTimes(2)

    await requests[1].resolve([openTicket])
    expectState(result, [openTicket], false, false)
  })

  it('keeps the last good results when a reload fails', async () => {
    const { result } = setup()
    await requests[0].resolve([openTicket])

    act(() => result.current.reload())
    await requests[1].reject()

    expectState(result, [openTicket], false, true)
  })

  it('ignores late successes and failures from earlier requests', async () => {
    const { result, rerender } = setup()
    rerender({ search: 'a', status: 'open' })
    rerender({ search: 'ab', status: 'open' })

    await requests[2].resolve([openTicket])
    expectState(result, [openTicket], false, false)

    await requests[0].resolve([closedTicket])
    expectState(result, [openTicket], false, false)

    await requests[1].reject()
    expectState(result, [openTicket], false, false)
  })

  it('updates only the matching ticket, without a request', async () => {
    const other = makeTicket({ id: 'other' })
    const { result } = setup()
    await requests[0].resolve([openTicket, other])

    act(() => result.current.updateTicket({ ...openTicket, status: 'closed' }))

    expectState(result, [{ ...openTicket, status: 'closed' }, other], false, false)
    expect(fetchTickets).toHaveBeenCalledTimes(1)
  })

  knownBug(
    'BUG: is loading again after switching away and back before a response (requirement 4)',
    async () => {
      const { result, rerender } = setup()
      await requests[0].resolve([openTicket])

      rerender({ search: '', status: 'closed' })
      rerender({ search: '', status: 'open' })

      expect(fetchTickets).toHaveBeenCalledTimes(3)
      expect(result.current.isLoading).toBe(true)
    },
  )
})
