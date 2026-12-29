import { describe, expect, it } from 'vitest'
import type { Priority, Ticket } from '../api'
import { sortTickets } from './sortTickets'

const ticket = (id: string, priority: Priority, day: string): Ticket => ({
  id,
  priority,
  subject: id,
  email: 'a@example.com',
  status: 'open',
  createdAt: `2026-11-${day}T00:00:00Z`,
})

const input = [
  ticket('low-new', 'low', '05'),
  ticket('high-old', 'high', '01'),
  ticket('normal', 'normal', '03'),
  ticket('high-new', 'high', '04'),
]
const ids = (tickets: Ticket[]) => tickets.map((t) => t.id)

describe('sortTickets', () => {
  it('puts the newest first', () => {
    expect(ids(sortTickets(input, 'newest'))).toEqual(['low-new', 'high-new', 'normal', 'high-old'])
  })

  it('orders by priority, newest first within one priority', () => {
    expect(ids(sortTickets(input, 'priority'))).toEqual(['high-new', 'high-old', 'normal', 'low-new'])
  })

  it('does not change the input, so switching order back and forth is stable', () => {
    const before = ids(input)
    const first = ids(sortTickets(input, 'newest'))
    sortTickets(input, 'priority')
    expect(ids(sortTickets(input, 'newest'))).toEqual(first)
    expect(ids(input)).toEqual(before)
  })
})
