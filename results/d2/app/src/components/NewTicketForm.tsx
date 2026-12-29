import { useRef, useState, type SubmitEvent } from 'react'
import { createTicket, type NewTicket, type Priority } from '../api'
import { validateTicket } from '../lib/validateTicket'

interface NewTicketFormProps {
  onCreated: () => void
}

type Phase = 'idle' | 'saving' | 'created' | 'failed'

const EMPTY_TICKET: NewTicket = { subject: '', email: '', priority: 'normal' }

export function NewTicketForm({ onCreated }: NewTicketFormProps) {
  const [values, setValues] = useState(EMPTY_TICKET)
  const [wasSubmitted, setWasSubmitted] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const subjectRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  const errors = validateTicket(values)
  const subjectError = wasSubmitted ? errors.subject : undefined
  const emailError = wasSubmitted ? errors.email : undefined

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setWasSubmitted(true)

    const firstInvalid = errors.subject ? subjectRef : errors.email ? emailRef : null
    if (firstInvalid) {
      setPhase('idle')
      firstInvalid.current?.focus()
      return
    }

    setPhase('saving')
    try {
      await createTicket({
        ...values,
        subject: values.subject.trim(),
        email: values.email.trim(),
      })
      setValues(EMPTY_TICKET)
      setWasSubmitted(false)
      setPhase('created')
      onCreated()
    } catch {
      setPhase('failed')
    }
  }

  return (
    <form aria-labelledby="new-ticket-heading" noValidate onSubmit={handleSubmit}>
      <h2 id="new-ticket-heading">New ticket</h2>

      <label htmlFor="subject">Subject</label>
      <input
        id="subject"
        ref={subjectRef}
        value={values.subject}
        aria-invalid={Boolean(subjectError)}
        aria-describedby={subjectError ? 'subject-error' : undefined}
        onChange={(event) => setValues({ ...values, subject: event.target.value })}
      />
      {subjectError && <p id="subject-error">{subjectError}</p>}

      <label htmlFor="email">Customer email</label>
      <input
        id="email"
        type="email"
        ref={emailRef}
        value={values.email}
        aria-invalid={Boolean(emailError)}
        aria-describedby={emailError ? 'email-error' : undefined}
        onChange={(event) => setValues({ ...values, email: event.target.value })}
      />
      {emailError && <p id="email-error">{emailError}</p>}

      <label htmlFor="priority">Priority</label>
      <select
        id="priority"
        value={values.priority}
        onChange={(event) => setValues({ ...values, priority: event.target.value as Priority })}
      >
        <option value="low">Low</option>
        <option value="normal">Normal</option>
        <option value="high">High</option>
      </select>

      <button type="submit" disabled={phase === 'saving'}>
        {phase === 'saving' ? 'Creating…' : 'Create ticket'}
      </button>

      {phase === 'created' && <p role="status">Ticket created.</p>}
      {phase === 'failed' && <p role="alert">Could not create the ticket. Try again.</p>}
    </form>
  )
}
