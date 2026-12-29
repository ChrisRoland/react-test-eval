import { useState } from 'react'
import type { StatusFilter } from '../api'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useTickets } from '../hooks/useTickets'
import { sortTickets, type SortOrder } from '../lib/sortTickets'
import { NewTicketForm } from './NewTicketForm'
import { TicketRow } from './TicketRow'

function describeResults(count: number, isLoading: boolean) {
  if (isLoading) return 'Loading tickets…'
  if (count === 0) return 'No tickets found.'
  return count === 1 ? '1 ticket' : `${count} tickets`
}

export function TicketBoard() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('open')
  const [sort, setSort] = useState<SortOrder>('newest')
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const { tickets, isLoading, hasFailed, reload, updateTicket } = useTickets(
    debouncedSearch,
    status,
  )

  return (
    <main>
      <h1>Support tickets</h1>
      <NewTicketForm onCreated={reload} />

      <section aria-labelledby="tickets-heading">
        <h2 id="tickets-heading">Tickets</h2>

        <div className="filters">
          <label htmlFor="search">Search tickets</label>
          <input
            id="search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
          >
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="all">All</option>
          </select>

          <label htmlFor="sort">Sort by</label>
          <select
            id="sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortOrder)}
          >
            <option value="newest">Newest first</option>
            <option value="priority">Priority</option>
          </select>
        </div>

        {hasFailed ? (
          <div role="alert">
            <p>Could not load tickets.</p>
            <button type="button" onClick={reload}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <p role="status">{describeResults(tickets.length, isLoading)}</p>
            <ul aria-busy={isLoading}>
              {sortTickets(tickets, sort).map((ticket) => (
                <TicketRow key={ticket.id} ticket={ticket} onChange={updateTicket} />
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  )
}
