import type { Ticket } from '../api'

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 't1',
    subject: 'Printer offline',
    email: 'ada@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-03T09:15:00Z',
    ...overrides,
  }
}
