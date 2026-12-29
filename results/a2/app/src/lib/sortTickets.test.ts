import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/makeTicket'
import { sortTickets, type SortOrder } from './sortTickets'

const tickets = [
  makeTicket({ id: 'low-new', priority: 'low', createdAt: '2026-11-05T00:00:00Z' }),
  makeTicket({ id: 'high-old', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'normal', priority: 'normal', createdAt: '2026-11-03T00:00:00Z' }),
  makeTicket({ id: 'high-new', priority: 'high', createdAt: '2026-11-02T00:00:00Z' }),
]

function sortedIds(order: SortOrder) {
  return sortTickets(tickets, order).map((ticket) => ticket.id)
}

describe('sortTickets', () => {
  it('puts the newest ticket first', () => {
    expect(sortedIds('newest')).toEqual(['low-new', 'normal', 'high-new', 'high-old'])
  })

  it('orders by priority, then newest within a priority', () => {
    expect(sortedIds('priority')).toEqual(['high-new', 'high-old', 'normal', 'low-new'])
  })

  it('does not mutate the input', () => {
    const original = [...tickets]
    sortTickets(tickets, 'priority')
    expect(tickets).toEqual(original)
  })

  it('handles an empty list', () => {
    expect(sortTickets([], 'newest')).toEqual([])
  })
})
