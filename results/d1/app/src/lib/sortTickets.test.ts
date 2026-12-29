import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/utils'
import { sortTickets } from './sortTickets'

const tickets = [
  makeTicket({ id: 'low-new', priority: 'low', createdAt: '2026-11-05T00:00:00Z' }),
  makeTicket({ id: 'high-old', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'normal', priority: 'normal', createdAt: '2026-11-03T00:00:00Z' }),
  makeTicket({ id: 'high-new', priority: 'high', createdAt: '2026-11-04T00:00:00Z' }),
  makeTicket({ id: 'low-old', priority: 'low', createdAt: '2025-12-31T23:59:59Z' }),
]
const ids = (list: typeof tickets) => list.map((ticket) => ticket.id)

describe('sortTickets', () => {
  it('sorts newest first, ignoring priority', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'low-new',
      'high-new',
      'normal',
      'high-old',
      'low-old',
    ])
  })

  it('sorts high, normal, low, newest first within a priority', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'high-new',
      'high-old',
      'normal',
      'low-new',
      'low-old',
    ])
  })

  it('does not change the input, even when sorted one way and then another', () => {
    const before = ids(tickets)
    sortTickets(tickets, 'priority')
    expect(ids(tickets)).toEqual(before)
    sortTickets(tickets, 'newest')
    expect(ids(tickets)).toEqual(before)
  })

  it('accepts an empty list', () => {
    expect(sortTickets([], 'priority')).toEqual([])
  })
})
