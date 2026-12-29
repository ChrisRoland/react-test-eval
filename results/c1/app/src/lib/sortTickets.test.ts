import { describe, expect, it } from 'vitest'
import type { Priority, Ticket } from '../api'
import { sortTickets } from './sortTickets'

function ticket(id: string, priority: Priority, createdAt: string): Ticket {
  return { id, priority, createdAt, subject: id, email: 'a@example.com', status: 'open' }
}

const tickets = [
  ticket('old-high', 'high', '2026-01-01T00:00:00Z'),
  ticket('new-low', 'low', '2026-03-01T00:00:00Z'),
  ticket('mid-normal', 'normal', '2026-02-01T00:00:00Z'),
  ticket('new-high', 'high', '2026-02-15T00:00:00Z'),
]
const ids = (list: Ticket[]) => list.map((t) => t.id)

describe('sortTickets', () => {
  it('puts the newest first', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'new-low',
      'new-high',
      'mid-normal',
      'old-high',
    ])
  })

  it('orders by priority, then newest within a priority', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'new-high',
      'old-high',
      'mid-normal',
      'new-low',
    ])
  })

  it('does not mutate its input, so switching order back and forth is stable', () => {
    const original = ids(tickets)
    const first = ids(sortTickets(tickets, 'newest'))
    sortTickets(tickets, 'priority')

    expect(ids(tickets)).toEqual(original)
    expect(ids(sortTickets(tickets, 'newest'))).toEqual(first)
  })

  it('orders timestamps with and without milliseconds', () => {
    const mixed = [
      ticket('seed', 'low', '2026-11-03T09:15:00Z'),
      ticket('created', 'low', '2026-12-29T10:00:00.123Z'),
    ]
    expect(ids(sortTickets(mixed, 'newest'))).toEqual(['created', 'seed'])
  })
})
