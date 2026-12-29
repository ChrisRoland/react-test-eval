import { describe, expect, it } from 'vitest'
import { makeTicket } from '../test/helpers'
import { sortTickets } from './sortTickets'

const tickets = [
  makeTicket({ id: 'low-new', priority: 'low', createdAt: '2026-11-05T00:00:00Z' }),
  makeTicket({ id: 'high-old', priority: 'high', createdAt: '2026-11-01T00:00:00Z' }),
  makeTicket({ id: 'normal', priority: 'normal', createdAt: '2026-11-03T00:00:00Z' }),
  makeTicket({ id: 'high-new', priority: 'high', createdAt: '2026-11-04T00:00:00Z' }),
  makeTicket({ id: 'low-old', priority: 'low', createdAt: '2026-11-02T00:00:00Z' }),
]
const ids = (list: typeof tickets) => list.map((ticket) => ticket.id)

describe('sortTickets', () => {
  it('sorts newest first', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'low-new',
      'high-new',
      'normal',
      'low-old',
      'high-old',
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

  it('leaves the input untouched when sorting one way and then the other', () => {
    const original = ids(tickets)
    const byPriority = sortTickets(tickets, 'priority')
    expect(ids(tickets)).toEqual(original)

    const byDate = sortTickets(byPriority, 'newest')
    expect(ids(byPriority)[0]).toBe('high-new')
    expect(ids(byDate)[0]).toBe('low-new')
    expect(byDate).not.toBe(byPriority)
  })

  it('handles an empty list', () => {
    expect(sortTickets([], 'priority')).toEqual([])
  })
})
