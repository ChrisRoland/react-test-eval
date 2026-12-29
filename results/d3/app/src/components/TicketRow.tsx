import { useId, useRef, useState } from 'react'
import { closeTicket, type Ticket } from '../api'
import { ConfirmDialog } from './ConfirmDialog'

interface TicketRowProps {
  ticket: Ticket
  onChange: (ticket: Ticket) => void
}

export function TicketRow({ ticket, onChange }: TicketRowProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const detailsId = useId()

  async function handleConfirm() {
    setIsConfirming(false)
    setHasFailed(false)
    onChange({ ...ticket, status: 'closed' })
    headingRef.current?.focus()

    try {
      await closeTicket(ticket.id)
    } catch {
      onChange(ticket)
      setHasFailed(true)
    }
  }

  return (
    <li className="ticket">
      <h3 ref={headingRef} tabIndex={-1}>
        {ticket.subject}
      </h3>
      <p>Priority: {ticket.priority}</p>

      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={detailsId}
        aria-label={`${isExpanded ? 'Hide' : 'Show'} details: ${ticket.subject}`}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {isExpanded ? 'Hide details' : 'Show details'}
      </button>

      {ticket.status === 'open' ? (
        <button
          type="button"
          aria-label={`Close ticket: ${ticket.subject}`}
          onClick={() => setIsConfirming(true)}
        >
          Close ticket
        </button>
      ) : (
        <p>Closed</p>
      )}

      {isExpanded && (
        <dl id={detailsId}>
          <dt>Customer</dt>
          <dd>{ticket.email}</dd>
          <dt>Created</dt>
          <dd>{ticket.createdAt.slice(0, 10)}</dd>
        </dl>
      )}

      {hasFailed && <p role="alert">Could not close this ticket.</p>}

      {isConfirming && (
        <ConfirmDialog
          title="Close this ticket?"
          description={ticket.subject}
          confirmLabel="Close ticket"
          onConfirm={handleConfirm}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </li>
  )
}
