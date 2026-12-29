import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/fixtures'
import { sortTickets } from './sortTickets'

const tickets = [
  makeTicket({ id: 'low-new', priority: 'low', createdAt: '2026-11-06T00:00:00Z' }),
  makeTicket({ id: 'high-old', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'normal', priority: 'normal', createdAt: '2026-11-04T00:00:00Z' }),
  makeTicket({ id: 'high-new', priority: 'high', createdAt: '2026-11-05T00:00:00Z' }),
]

const ids = (list: { id: string }[]) => list.map((ticket) => ticket.id)

describe('sortTickets', () => {
  it('sorts newest first', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'low-new',
      'high-new',
      'normal',
      'high-old',
    ])
  })

  it('sorts high, normal, low, newest first within a priority', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'high-new',
      'high-old',
      'normal',
      'low-new',
    ])
  })

  it('does not change the list it is given', () => {
    const before = ids(tickets)
    sortTickets(tickets, 'priority')
    expect(ids(tickets)).toEqual(before)
  })

  it('accepts an empty list', () => {
    expect(sortTickets([], 'newest')).toEqual([])
  })
})
