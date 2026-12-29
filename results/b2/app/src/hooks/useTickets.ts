import { useEffect, useState } from 'react'
import { fetchTickets, type StatusFilter, type Ticket } from '../api'

interface LoadResult {
  key: string
  tickets: Ticket[]
  failed: boolean
}

export function useTickets(search: string, status: StatusFilter) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult>({ key: '', tickets: [], failed: false })
  const key = `${attempt}/${status}/${search}`

  useEffect(() => {
    let isCurrent = true

    fetchTickets({ search, status }).then(
      (tickets) => {
        if (!isCurrent) return
        setResult({ key, tickets, failed: false })
      },
      () => {
        if (!isCurrent) return
        setResult((previous) => ({ ...previous, key, failed: true }))
      },
    )

    return () => {
      isCurrent = false
    }
  }, [key, search, status])

  function reload() {
    setAttempt((count) => count + 1)
  }

  function updateTicket(updated: Ticket) {
    setResult((previous) => ({
      ...previous,
      tickets: previous.tickets.map((ticket) => (ticket.id === updated.id ? updated : ticket)),
    }))
  }

  const isLoading = result.key !== key

  return {
    tickets: result.tickets,
    isLoading,
    hasFailed: !isLoading && result.failed,
    reload,
    updateTicket,
  }
}
