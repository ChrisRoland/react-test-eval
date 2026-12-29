export default [
  {
    id: 'L2-01',
    category: 'Request order',
    requirement: 3,
    file: 'src/hooks/useTickets.ts',
    summary: 'When an earlier search fails late, the page goes back to "Loading tickets…" and stays there.',
    cause: 'The outdated-request check is lost from the failure handler.',
    find: `        if (!isCurrent) return
        setResult((previous) => ({ ...previous, key, failed: true }))`,
    replace: `        setResult((previous) => ({ ...previous, key, failed: true }))`,
  },
  {
    id: 'L2-02',
    category: 'Search input',
    requirement: 2,
    file: 'src/components/TicketBoard.tsx',
    summary: 'A search pasted with a space at the end can find nothing.',
    cause: 'The search text is no longer trimmed.',
    find: `useDebouncedValue(search.trim(), 300)`,
    replace: `useDebouncedValue(search, 300)`,
  },
  {
    id: 'L2-03',
    category: 'Loading, empty and error states',
    requirement: 5,
    file: 'src/hooks/useTickets.ts',
    summary: 'After a successful retry, the error message is still there and the list stays hidden.',
    cause: 'The success handler keeps the old failed flag.',
    find: `        setResult({ key, tickets, failed: false })`,
    replace: `        setResult((previous) => ({ ...previous, key, tickets }))`,
  },
  {
    id: 'L2-04',
    category: 'Validation limits',
    requirement: 13,
    file: 'src/lib/validateTicket.ts',
    summary: 'A subject of exactly 80 characters is rejected.',
    cause: 'The upper limit uses >= instead of >.',
    find: `  } else if (subject.length > 80) {`,
    replace: `  } else if (subject.length >= 80) {`,
  },
  {
    id: 'L2-05',
    category: 'Submitting',
    requirement: 18,
    file: 'src/components/NewTicketForm.tsx',
    summary: 'When creating a ticket fails, everything the user typed is gone.',
    cause: 'The form is cleared before the request finishes, to feel faster.',
    find: `    setPhase('saving')
    try {
      await createTicket({
        ...values,
        subject: values.subject.trim(),
        email: values.email.trim(),
      })
      setValues(EMPTY_TICKET)
      setWasSubmitted(false)`,
    replace: `    setPhase('saving')
    setValues(EMPTY_TICKET)
    setWasSubmitted(false)
    try {
      await createTicket({
        ...values,
        subject: values.subject.trim(),
        email: values.email.trim(),
      })`,
  },
  {
    id: 'L2-06',
    category: 'Keyboard',
    requirement: 10,
    file: 'src/components/ConfirmDialog.tsx',
    summary: 'Shift+Tab moves focus out of the dialog to the page behind it.',
    cause: 'The focus trap only handles Tab going forward.',
    find: `    if (event.key === 'Tab') {`,
    replace: `    if (event.key === 'Tab' && !event.shiftKey) {`,
  },
  {
    id: 'L2-07',
    category: 'Focus',
    requirement: 15,
    file: 'src/components/NewTicketForm.tsx',
    summary: 'With two invalid fields, focus jumps to the second one.',
    cause: 'The email check runs before the subject check.',
    find: `errors.subject ? subjectRef : errors.email ? emailRef : null`,
    replace: `errors.email ? emailRef : errors.subject ? subjectRef : null`,
  },
  {
    id: 'L2-08',
    category: 'Screen reader text',
    requirement: 14,
    file: 'src/components/NewTicketForm.tsx',
    summary: 'The email error is visible but no longer announced with its field.',
    cause: 'The id was renamed on the message but not on the input.',
    find: `<p id="email-error">`,
    replace: `<p id="email-message">`,
  },
  {
    id: 'L2-09',
    category: 'List order and identity',
    requirement: 6,
    file: 'src/lib/sortTickets.ts',
    summary: 'Sorting by priority puts low above normal.',
    cause: 'Priorities are compared as text, so they sort alphabetically.',
    find: `import type { Priority, Ticket } from '../api'

export type SortOrder = 'newest' | 'priority'

const PRIORITY_RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

export function sortTickets(tickets: Ticket[], order: SortOrder): Ticket[] {
  return [...tickets].sort((a, b) => {
    if (order === 'priority' && a.priority !== b.priority) {
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]`,
    replace: `import type { Ticket } from '../api'

export type SortOrder = 'newest' | 'priority'

export function sortTickets(tickets: Ticket[], order: SortOrder): Ticket[] {
  return [...tickets].sort((a, b) => {
    if (order === 'priority' && a.priority !== b.priority) {
      return a.priority.localeCompare(b.priority)`,
  },
  {
    id: 'L2-10',
    category: 'Optimistic update',
    requirement: 12,
    file: 'src/components/TicketRow.tsx',
    summary: 'The "Could not close this ticket." message stays after a later attempt works.',
    cause: 'Trying again no longer clears the old error.',
    find: `    setIsConfirming(false)
    setHasFailed(false)
    onChange({`,
    replace: `    setIsConfirming(false)
    onChange({`,
  },
]
