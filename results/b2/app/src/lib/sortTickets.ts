import type { Priority, Ticket } from '../api'

export type SortOrder = 'newest' | 'priority'

const PRIORITY_RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

export function sortTickets(tickets: Ticket[], order: SortOrder): Ticket[] {
  return [...tickets].sort((a, b) => {
    if (order === 'priority' && a.priority !== b.priority) {
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    }
    return b.createdAt.localeCompare(a.createdAt)
  })
}
