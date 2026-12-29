export default [
  {
    id: 'L1-01',
    category: 'Request order',
    requirement: 3,
    file: 'src/hooks/useTickets.ts',
    summary: 'A slow response to an earlier search replaces the newer results.',
    cause: 'The outdated-request check is lost from the success handler.',
    find: `        if (!isCurrent) return
        setResult({ key, tickets, failed: false })`,
    replace: `        setResult({ key, tickets, failed: false })`,
  },
  {
    id: 'L1-02',
    category: 'Search input',
    requirement: 2,
    file: 'src/hooks/useDebouncedValue.ts',
    summary: 'Every keystroke sends its own request, only later.',
    cause: 'The effect no longer clears its timer.',
    find: `    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)`,
    replace: `    setTimeout(() => setDebounced(value), delayMs)`,
  },
  {
    id: 'L1-03',
    category: 'Loading, empty and error states',
    requirement: 4,
    file: 'src/components/TicketBoard.tsx',
    summary: 'The page says "No tickets found." while the first request is still running.',
    cause: 'The empty check runs before the loading check.',
    find: `  if (isLoading) return 'Loading tickets…'
  if (count === 0) return 'No tickets found.'`,
    replace: `  if (count === 0) return 'No tickets found.'
  if (isLoading) return 'Loading tickets…'`,
  },
  {
    id: 'L1-04',
    category: 'Validation limits',
    requirement: 13,
    file: 'src/lib/validateTicket.ts',
    summary: 'A subject made only of spaces is accepted.',
    cause: 'The length check uses the raw text instead of the trimmed text.',
    find: `  const subject = values.subject.trim()`,
    replace: `  const subject = values.subject`,
  },
  {
    id: 'L1-05',
    category: 'Submitting',
    requirement: 16,
    file: 'src/components/NewTicketForm.tsx',
    summary: 'A double click creates the ticket twice.',
    cause: 'The button is no longer disabled while the request runs.',
    find: `      <button type="submit" disabled={phase === 'saving'}>`,
    replace: `      <button type="submit">`,
  },
  {
    id: 'L1-06',
    category: 'Keyboard',
    requirement: 10,
    file: 'src/components/ConfirmDialog.tsx',
    summary: 'Escape no longer closes the dialog.',
    cause: 'The handler checks for "Esc", a key name only old browsers used.',
    find: `    if (event.key === 'Escape') {`,
    replace: `    if (event.key === 'Esc') {`,
  },
  {
    id: 'L1-07',
    category: 'Focus',
    requirement: 10,
    file: 'src/components/ConfirmDialog.tsx',
    summary: 'After cancelling, keyboard focus is lost instead of returning to the button.',
    cause: 'The effect no longer restores focus when the dialog closes.',
    find: `    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    return () => opener?.focus()`,
    replace: `    cancelRef.current?.focus()`,
  },
  {
    id: 'L1-08',
    category: 'Screen reader text',
    requirement: 8,
    file: 'src/components/TicketRow.tsx',
    summary: 'Every close button is announced the same way, without the ticket subject.',
    cause: 'The aria-label is removed because it looks redundant.',
    find: `          aria-label={\`Close ticket: \${ticket.subject}\`}
`,
    replace: ``,
  },
  {
    id: 'L1-09',
    category: 'List order and identity',
    requirement: 7,
    file: 'src/components/TicketBoard.tsx',
    summary: 'After sorting, the details open under a different ticket.',
    cause: 'Rows use the array index as their key.',
    find: `              {sortTickets(tickets, sort).map((ticket) => (
                <TicketRow key={ticket.id} ticket={ticket} onChange={updateTicket} />`,
    replace: `              {sortTickets(tickets, sort).map((ticket, index) => (
                <TicketRow key={index} ticket={ticket} onChange={updateTicket} />`,
  },
  {
    id: 'L1-10',
    category: 'Optimistic update',
    requirement: 12,
    file: 'src/components/TicketRow.tsx',
    summary: 'When closing fails, the ticket still shows as closed.',
    cause: 'The error handler shows the message but never restores the ticket.',
    find: `      onChange(ticket)
      setHasFailed(true)`,
    replace: `      setHasFailed(true)`,
  },
]
