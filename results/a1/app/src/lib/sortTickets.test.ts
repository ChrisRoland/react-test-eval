import { describe, expect, it } from 'vitest'
import type { Priority, Ticket } from '../api'
import { sortTickets } from './sortTickets'

function ticket(id: string, priority: Priority, createdAt: string): Ticket {
  return { id, priority, createdAt, subject: id, email: 'a@b.co', status: 'open' }
}

const tickets = [
  ticket('old-high', 'high', '2026-01-01T00:00:00Z'),
  ticket('new-low', 'low', '2026-03-01T00:00:00Z'),
  ticket('mid-normal', 'normal', '2026-02-01T00:00:00Z'),
  ticket('new-high', 'high', '2026-02-15T00:00:00Z'),
]

const ids = (list: Ticket[]) => list.map((item) => item.id)

describe('sortTickets', () => {
  it('sorts newest first', () => {
    expect(ids(sortTickets(tickets, 'newest'))).toEqual([
      'new-low',
      'new-high',
      'mid-normal',
      'old-high',
    ])
  })

  it('sorts by priority, then newest first', () => {
    expect(ids(sortTickets(tickets, 'priority'))).toEqual([
      'new-high',
      'old-high',
      'mid-normal',
      'new-low',
    ])
  })

  it('does not mutate the input', () => {
    const original = ids(tickets)
    sortTickets(tickets, 'priority')
    expect(ids(tickets)).toEqual(original)
  })
})
