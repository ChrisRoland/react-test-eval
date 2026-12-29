export type Status = 'open' | 'closed'
export type StatusFilter = Status | 'all'
export type Priority = 'low' | 'normal' | 'high'

export interface Ticket {
  id: string
  subject: string
  email: string
  priority: Priority
  status: Status
  createdAt: string
}

export interface TicketQuery {
  search: string
  status: StatusFilter
}

export interface NewTicket {
  subject: string
  email: string
  priority: Priority
}

let tickets: Ticket[] = [
  {
    id: 't1',
    subject: 'Printer offline on second floor',
    email: 'ada@example.com',
    priority: 'low',
    status: 'open',
    createdAt: '2026-11-03T09:15:00Z',
  },
  {
    id: 't2',
    subject: 'Cannot reset my password',
    email: 'kofi@example.com',
    priority: 'high',
    status: 'open',
    createdAt: '2026-11-02T14:40:00Z',
  },
  {
    id: 't3',
    subject: 'Invoice shows the wrong address',
    email: 'mina@example.com',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-11-01T08:05:00Z',
  },
  {
    id: 't4',
    subject: 'Password email never arrives',
    email: 'luis@example.com',
    priority: 'normal',
    status: 'closed',
    createdAt: '2026-10-28T16:20:00Z',
  },
]

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function fetchTickets({ search, status }: TicketQuery): Promise<Ticket[]> {
  await wait(300)
  const text = search.toLowerCase()
  return tickets.filter(
    (ticket) =>
      (status === 'all' || ticket.status === status) &&
      ticket.subject.toLowerCase().includes(text),
  )
}

export async function createTicket(input: NewTicket): Promise<Ticket> {
  await wait(300)
  const ticket: Ticket = {
    ...input,
    id: crypto.randomUUID(),
    status: 'open',
    createdAt: new Date().toISOString(),
  }
  tickets = [ticket, ...tickets]
  return ticket
}

export async function closeTicket(id: string): Promise<void> {
  await wait(300)
  tickets = tickets.map((ticket) => (ticket.id === id ? { ...ticket, status: 'closed' } : ticket))
}
