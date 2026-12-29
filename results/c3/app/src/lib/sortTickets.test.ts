import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/factories'
import { sortTickets } from './sortTickets'

const tickets = [
  makeTicket({ id: 'old-high', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'new-low', priority: 'low', createdAt: '2026-11-04T00:00:00Z' }),
  makeTicket({ id: 'mid-normal', priority: 'normal', createdAt: '2026-11-02T00:00:00Z' }),
  makeTicket({ id: 'new-high', priority: 'high', createdAt: '2026-11-03T00:00:00Z' }),
]
const ids = (list: typeof tickets) => list.map((ticket) => ticket.id)

describe('sortTickets', () => {
  it('puts the newest first', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'new-low',
      'new-high',
      'mid-normal',
      'old-high',
    ])
  })

  it('orders high, normal, low, newest first within a priority', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'new-high',
      'old-high',
      'mid-normal',
      'new-low',
    ])
  })

  it('can switch order back and forth without changing the input', () => {
    const before = ids(tickets)
    const first = ids(sortTickets(tickets, 'newest'))
    sortTickets(tickets, 'priority')
    expect(ids(sortTickets(tickets, 'newest'))).toEqual(first)
    expect(ids(tickets)).toEqual(before)
  })

  it('handles an empty list', () => {
    expect(sortTickets([], 'priority')).toEqual([])
  })
})
