import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/helpers'
import { sortTickets } from './sortTickets'

const tickets = [
  makeTicket({ id: 'old-high', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'new-low', priority: 'low', createdAt: '2026-11-04T00:00:00Z' }),
  makeTicket({ id: 'mid-normal', priority: 'normal', createdAt: '2026-11-02T00:00:00Z' }),
  makeTicket({ id: 'new-high', priority: 'high', createdAt: '2026-11-03T00:00:00Z' }),
]

const ids = (list: { id: string }[]) => list.map((ticket) => ticket.id)

describe('sortTickets', () => {
  it('sorts newest first, ignoring priority', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'new-low',
      'new-high',
      'mid-normal',
      'old-high',
    ])
  })

  it('sorts by priority, then newest first within a priority', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'new-high',
      'old-high',
      'mid-normal',
      'new-low',
    ])
  })

  it('does not mutate the input', () => {
    const before = ids(tickets)
    sortTickets(tickets, 'priority')
    expect(ids(tickets)).toEqual(before)
  })

  it('handles an empty list', () => {
    expect(sortTickets([], 'newest')).toEqual([])
  })
})
