import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'
import { deferred, knownBug, makeTicket, type Deferred } from '../test/utils'
import { useTickets } from './useTickets'

vi.mock('../api')

let requests: Deferred<Ticket[]>[]

beforeEach(() => {
  vi.resetAllMocks()
  requests = []
  vi.mocked(fetchTickets).mockImplementation(() => {
    const request = deferred<Ticket[]>()
    requests.push(request)
    return request.promise
  })
})

const first = makeTicket({ id: 'first' })
const second = makeTicket({ id: 'second' })

const setup = () =>
  renderHook(({ search, status }) => useTickets(search, status), {
    initialProps: { search: '', status: 'open' as StatusFilter },
  })

type Hook = ReturnType<typeof setup>

function expectState(
  { result }: Hook,
  tickets: Ticket[],
  { isLoading = false, hasFailed = false } = {},
) {
  expect(result.current.tickets).toEqual(tickets)
  expect(result.current.isLoading).toBe(isLoading)
  expect(result.current.hasFailed).toBe(hasFailed)
}

describe('useTickets', () => {
  it('loads, then keeps the old results while the next query loads', async () => {
    const hook = setup()
    expectState(hook, [], { isLoading: true })
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: '', status: 'open' })

    await requests[0].resolve([first])
    expectState(hook, [first])

    hook.rerender({ search: 'x', status: 'all' })
    expectState(hook, [first], { isLoading: true })
    expect(fetchTickets).toHaveBeenLastCalledWith({ search: 'x', status: 'all' })

    await requests[1].resolve([second])
    expectState(hook, [second])
    expect(fetchTickets).toHaveBeenCalledTimes(2)
  })

  it('ignores earlier responses, whether they succeed or fail', async () => {
    const hook = setup()
    hook.rerender({ search: 'a', status: 'open' })
    hook.rerender({ search: 'ab', status: 'open' })

    await requests[2].resolve([second])
    expectState(hook, [second])
    await requests[0].resolve([first])
    expectState(hook, [second])
    await requests[1].reject()
    expectState(hook, [second])
  })

  it('reports a failure, then recovers on reload', async () => {
    const hook = setup()
    await requests[0].reject()
    expectState(hook, [], { hasFailed: true })

    act(() => hook.result.current.reload())
    expectState(hook, [], { isLoading: true })
    expect(requests).toHaveLength(2)

    await requests[1].resolve([first])
    expectState(hook, [first])
  })

  it('keeps earlier results when a later load fails', async () => {
    const hook = setup()
    await requests[0].resolve([first])
    act(() => hook.result.current.reload())
    await requests[1].reject()
    expectState(hook, [first], { hasFailed: true })
  })

  it('updates only the matching ticket and sends no request', async () => {
    const hook = setup()
    await requests[0].resolve([first, second])

    act(() => hook.result.current.updateTicket({ ...second, status: 'closed' }))
    expectState(hook, [first, { ...second, status: 'closed' }])

    act(() => hook.result.current.updateTicket(makeTicket({ id: 'unknown' })))
    expectState(hook, [first, { ...second, status: 'closed' }])
    expect(fetchTickets).toHaveBeenCalledTimes(1)
  })

  // BUG (requirement 4): returning to the query of the last response, before the
  // query in between has answered, is treated as already loaded.
  knownBug('BUG: says it is loading after switching away and straight back', async () => {
    const hook = setup()
    await requests[0].resolve([first])
    hook.rerender({ search: '', status: 'closed' })
    hook.rerender({ search: '', status: 'open' })
    expect(requests).toHaveLength(3)
    expect(hook.result.current.isLoading).toBe(true)
  })

  knownBug('BUG: does not show an old failure while the same query is being retried', async () => {
    const hook = setup()
    await requests[0].reject()
    hook.rerender({ search: '', status: 'closed' })
    hook.rerender({ search: '', status: 'open' })
    expect(requests).toHaveLength(3)
    expect(hook.result.current.hasFailed).toBe(false)
  })
})
