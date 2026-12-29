import type { NewTicket } from '../api'

export interface TicketErrors {
  subject?: string
  email?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateTicket(values: NewTicket): TicketErrors {
  const errors: TicketErrors = {}
  const subject = values.subject.trim()

  if (subject.length < 5) {
    errors.subject = 'Enter at least 5 characters.'
  } else if (subject.length > 80) {
    errors.subject = 'Use 80 characters or fewer.'
  }

  if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  return errors
}
