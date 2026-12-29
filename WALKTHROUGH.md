# Code walkthrough

Each section shows the complete file first, then explains why each part is there. Read part 1 if you want to understand the app and where bugs can hide in it. Read part 2 if you want to understand how the test is scored.

Keep this file away from the agent. It explains the bugs.

The app also has bugs of its own, which the test runs turned up. The README lists them, and the sections below point to the code behind each one.

## The idea in five steps

1. The agent gets a private copy of the original app and writes tests for it.
2. Those tests run on the original app. Tests that don't pass every time are set aside.
3. A script adds one bug to the app and runs the tests again.
4. If a test that used to pass now fails, the bug was caught.
5. Steps 3 and 4 repeat for every bug, every run and every prompt.

This is a small, hand-picked form of mutation testing. Tools such as Stryker make hundreds of tiny automatic changes. This kit makes 20 changes chosen to look like mistakes a developer could make.

---

# Part 1: the app

The app's code has no comments. A comment such as "ignore late responses" would act as a requirement and help the agent in the code-only runs.

## `app/src/api.ts`

```ts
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
```

- **The types** describe what the rest of the app can expect. `StatusFilter` adds `'all'` to the two real statuses, because "all" is something you can filter by but not something a ticket can be.
- **`let tickets`** stands in for a database, so the app runs without a backend.
- **`wait(300)`** makes every call take time. Without it you would never see a loading state.
- **All three calls are in one file**, so a test can replace them together with `vi.mock('./api')`.

## `app/src/hooks/useDebouncedValue.ts`

```ts
import { useEffect, useState } from 'react'

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
```

- **`debounced`** holds the delayed copy of the value. The component searches with this one, not with the text being typed.
- **The effect** starts a timer each time `value` changes.
- **The cleanup** cancels the previous timer. React runs it before the next effect, so typing five letters starts five timers and cancels four.

Without the cleanup, all five timers fire and send five requests, just 300 ms late. That is bug L1-02. It's easy to miss because the search still ends on the right result.

## `app/src/hooks/useTickets.ts`

```ts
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
```

This is the most important file to understand.

- **`key`** names the request the page wants right now. It changes when the search, the status or the attempt number changes.
- **`result.key`** names the request the page last heard back from.
- **`isLoading`** compares the two. If they differ, an answer is still on its way.
- **That comparison has a gap**, which the B runs found. Switch the filter from Open to Closed and back before the Closed request finishes. `key` is now the same as `result.key` again, so `isLoading` is `false`, even though a new request is running.
- **`isCurrent`** belongs to one run of the effect. When the search changes, React runs the cleanup, which sets the old run's flag to `false`. A late answer to the old search then finds its flag is `false` and does nothing. The React docs use the same pattern, with a variable called `ignore`.
- **The check appears twice**, once for success and once for failure. An old request can fail late just as easily as it can succeed late. L1-01 removes the first check and L2-01 removes the second.
- **`failed: false`** in the success handler clears an earlier error. L2-03 keeps the old flag instead, so the error message never goes away.
- **`reload`** adds one to `attempt`. That changes `key`, which makes the effect run again.
- **`updateTicket`** swaps one ticket in the list without asking the server. `TicketRow` uses it to show a ticket as closed straight away.
- **It has a gap too.** If a list request is already running, its older answer arrives afterwards and replaces the whole list, so the ticket shows as open again.

## `app/src/lib/sortTickets.ts`

```ts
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
```

- **`[...tickets]`** copies the list first. `sort` changes the array it's called on, and this array belongs to React state.
- **`PRIORITY_RANK`** gives each priority a number. Sorting the words themselves gives high, low, normal, which is bug L2-09.
- **`createdAt.localeCompare`** works because dates written as `2026-11-03T09:15:00Z` sort correctly as text. Putting `b` before `a` gives newest first.

## `app/src/lib/validateTicket.ts`

```ts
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
```

- **It returns messages, not true or false**, so the form can show each message beside its field.
- **`subject.length`** counts most emoji as two characters, because JavaScript strings are measured in UTF-16 units. Three emoji pass the five-character minimum. All three C runs reported this.
- **`trim()`** runs before the length check. Otherwise five spaces count as a subject, which is bug L1-04.
- **`EMAIL_PATTERN`** only checks for text, an `@`, more text, a dot and more text. It accepts addresses such as `ada@example..com`, which the B runs reported.
- **`> 80`** allows exactly 80 characters. Using `>=` rejects them, which is bug L2-04. Only a test at exactly 80 can tell the two apart.

## `app/src/components/ConfirmDialog.tsx`

```tsx
import { useEffect, useId, useRef, type KeyboardEvent } from 'react'

interface ConfirmDialogProps {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    return () => opener?.focus()
  }, [])

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      onCancel()
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      const next = document.activeElement === cancelRef.current ? confirmRef : cancelRef
      next.current?.focus()
    }
  }

  return (
    <div className="backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="dialog"
        onKeyDown={handleKeyDown}
      >
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        <button type="button" ref={cancelRef} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" ref={confirmRef} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}
```

This follows the WAI-ARIA pattern for modal dialogs.

- **`useId`** creates ids that are unique even if two dialogs exist. `aria-labelledby` and `aria-describedby` use them, so a screen reader announces the title and description when the dialog opens.
- **The effect** remembers which element had focus, then moves focus to Cancel, the safe choice.
- **The effect's cleanup** runs when the dialog closes and puts focus back. Without it, a keyboard user is sent back to the top of the page. That is bug L1-07.
- **`Escape`** cancels. L1-06 checks for `'Esc'`, the name some old browsers used.
- **`Tab`** is handled by hand to keep focus inside. There are only two buttons, so the next one is always the other one, in both directions. L2-06 handles only forward Tab, so Shift+Tab escapes.
- **Both keys only work while focus is inside the dialog.** Click the dialog's text and focus moves to the page, so Escape no longer reaches `handleKeyDown`. Two of the three B runs found this.

## `app/src/components/TicketRow.tsx`

```tsx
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
```

- **The three `useState` calls** belong to one row: whether it's expanded, whether its dialog is open, and whether closing it failed. This matters for bug L1-09. If React matches rows by position instead of by ticket, this state ends up on the wrong ticket.
- **`handleConfirm`** works in a deliberate order:
  1. Close the dialog and clear any old error. L2-10 forgets to clear it.
  2. Show the ticket as closed before the server answers. This is called an optimistic update.
  3. Move focus to the subject, because the button that had focus is about to disappear.
  4. Send the request. If it fails, put the original ticket back and say so. L1-10 forgets to put it back.
- **`createdAt.slice(0, 10)`** takes the date from the stored UTC time, so it can be a day off for the user. All three C runs reported this.
- **The error lives in the row.** If the user changes the filter before a failed close comes back, the row is gone and so is its error. Two C runs reported this.
- **`aria-label`** adds the subject to each button's name. Without it, a screen reader user hears "Close ticket" three times with no way to tell which is which. That is bug L1-08.

## `app/src/components/NewTicketForm.tsx`

```tsx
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
```

- **`errors`** is worked out on every render, so a message disappears as soon as its field is valid.
- **`wasSubmitted`** hides those errors until the first attempt to submit.
- **`firstInvalid`** picks the field to focus. The order of the two checks has to match the order on the page. L2-07 swaps them.
- **`phase`** records where the request is: not sent, saving, created or failed. The button, its label and both messages depend on it.
- **`disabled={phase === 'saving'}`** stops a double click creating two tickets. L1-05 removes it.
- **`setValues(EMPTY_TICKET)` comes after `await`**, so the form is only cleared once the server has the ticket. L2-05 clears it first, and a failure then loses what the user typed.
- **`aria-describedby`** has to match the message's `id` exactly. L2-08 changes only one of them. The page looks the same, but a screen reader no longer reads the error with the field.
- **`noValidate`** turns off the browser's own error bubbles so they don't compete with these messages.
- **The fields stay editable while saving**, and `setValues(EMPTY_TICKET)` then clears whatever was typed in the meantime. All three A runs reported this. The requirements don't cover it.

## `app/src/components/TicketBoard.tsx`

```tsx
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
```

- **`describeResults`** checks `isLoading` before `count`. Before the first answer arrives the count is 0, so the other order says "No tickets found." too early. That is bug L1-03.
- **`search.trim()` runs before the delay**, so adding a space at the end doesn't count as a new search. L2-02 removes it.
- **`key={ticket.id}`** tells React which row is which ticket. L1-09 uses the position instead, so expanded details stay in place while the tickets move.
- **`onCreated={reload}`** asks the server for the list again after a ticket is created, so the new ticket only appears if it matches the current filter.
- **The error replaces the whole list.** A failed refresh removes every row, so open details are closed again after a retry. Pressing "Try again" also removes the button that had focus. The C runs reported both.
- **`role="status"`** makes screen readers announce the result count when it changes. `role="alert"` does the same for the error, more urgently.

---

# Part 2: the scripts

## `config.mjs`

```js
// Keep these the same for every run. `npm run lock` records them.
export const MODEL = 'claude-sonnet-5-6'
export const EFFORT = 'medium'
```

The model and effort level are in one small file so every run uses the same ones. `npm run lock` records them, so changing them halfway through stops the scripts.

## `bugs/list-1.mjs` (one entry)

```js
{
  id: 'L1-06',
  category: 'Keyboard',
  requirement: 10,
  file: 'src/components/ConfirmDialog.tsx',
  summary: 'Escape no longer closes the dialog.',
  cause: 'The handler checks for "Esc", a key name only old browsers used.',
  find: `    if (event.key === 'Escape') {`,
  replace: `    if (event.key === 'Esc') {`,
}
```

A bug is a piece of text to find and the text to put in its place. That makes each bug easy to read, easy to undo and easy to show in the article. Each category appears once in each list, so the two lists cover the same ground.

## `scripts/lib.mjs`

```js
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const APP = path.join(ROOT, 'app')
export const RESULTS = path.join(ROOT, 'results')
export const WORK = path.join(ROOT, '.work')

const LOCK_FILE = path.join(ROOT, 'bugs', 'LOCK.json')
const NOT_COPIED = new Set(['node_modules', 'dist', 'coverage', '.git'])
const TEST_TIMEOUT_MS = 5 * 60 * 1000

export function fail(message) {
  console.error(`\n${message}\n`)
  process.exit(1)
}

export function parseRun(name) {
  if (!/^[a-d][1-9]\d*$/.test(name ?? '')) fail('Give a run name such as a1, b2, c3 or d1.')
  const dir = path.join(RESULTS, name)
  return { name, prompt: name[0], dir, app: path.join(dir, 'app') }
}

export function readText(file) {
  return fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
}

export function readJson(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

export function listFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort()
}

// ---------- commands ----------

export function runCommand(command, args, options = {}) {
  // On Windows, npm and claude can be scripts, which only run through a shell.
  const useShell = process.platform === 'win32' && !path.isAbsolute(command)
  return spawnSync(command, useShell ? args.map((arg) => `"${arg}"`) : args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    shell: useShell,
    ...options,
  })
}

// ---------- project copies ----------

export function copyProject(from, to) {
  fs.rmSync(to, { recursive: true, force: true })
  fs.cpSync(from, to, {
    recursive: true,
    filter: (source) => !NOT_COPIED.has(path.basename(source)),
  })
}

export function linkPackages(dir) {
  fs.symlinkSync(path.join(APP, 'node_modules'), path.join(dir, 'node_modules'), 'junction')
}

// ---------- bugs ----------

export async function loadBugs(list) {
  const file = path.join(ROOT, 'bugs', `list-${list}.mjs`)
  if (!fs.existsSync(file)) fail('Give a bug list: 1 or 2.')
  return (await import(pathToFileURL(file))).default
}

export function applyBug(dir, bug) {
  const file = path.join(dir, bug.file)
  const original = readText(file)
  if (original.split(bug.find).length !== 2) {
    fail(`${bug.id}: the text to find must appear exactly once in ${bug.file}.`)
  }
  fs.writeFileSync(file, original.replace(bug.find, () => bug.replace))
  return () => fs.writeFileSync(file, original)
}

// ---------- tests ----------

export function runTests(dir) {
  const output = path.join(dir, 'test-results.json')
  fs.rmSync(output, { force: true })

  const vitest = path.join(dir, 'node_modules', 'vitest', 'vitest.mjs')
  const run = runCommand(
    process.execPath,
    [vitest, 'run', '--reporter=json', `--outputFile=${output}`],
    { cwd: dir, timeout: TEST_TIMEOUT_MS },
  )

  const tests = new Map()
  const files = readJson(output)?.testResults ?? []
  for (const file of files) {
    const testFile = path.relative(fs.realpathSync(dir), file.name)
    for (const test of file.assertionResults) {
      const base = `${testFile}: ${test.fullName}`
      let name = base
      for (let copy = 2; tests.has(name); copy++) name = `${base} (${copy})`
      tests.set(name, test.status)
    }
  }

  return {
    tests,
    fileCount: files.length,
    isGreen: run.status === 0,
    timedOut: run.error?.code === 'ETIMEDOUT',
    log: `${run.stdout}\n${run.stderr}`,
  }
}

// ---------- lock ----------

function fingerprint() {
  const files = [
    'config.mjs',
    'bugs/list-1.mjs',
    'bugs/list-2.mjs',
    'requirements/REQUIREMENTS.md',
    'prompts/a.md',
    'prompts/b.md',
    ...listFiles(path.join(APP, 'src')).map((file) => path.join('app/src', file)),
  ]
  return Object.fromEntries(
    files.map((file) => [
      file.replaceAll('\\', '/'),
      createHash('sha256').update(readText(path.join(ROOT, file))).digest('hex'),
    ]),
  )
}

export function writeLock() {
  writeJson(LOCK_FILE, { lockedAt: new Date().toISOString(), files: fingerprint() })
}

export function requireLock() {
  const lock = readJson(LOCK_FILE)
  if (!lock) fail('Lock the bug lists first: npm run lock')
  const current = fingerprint()
  const changed = Object.keys({ ...lock.files, ...current }).filter(
    (file) => lock.files[file] !== current[file],
  )
  if (changed.length > 0) {
    fail(
      `These files changed after they were locked:\n  ${changed.join('\n  ')}\n` +
        'Undo the change. If you must keep it, run npm run lock again and redo every run.',
    )
  }
}
```

These are the helpers the other scripts share.

- **`readText`** turns Windows line endings into plain ones. Without that, multi-line `find` text would never match on Windows.
- **`runCommand`** runs `npm` and `claude`. On Windows those need a shell and quoted arguments, so it handles both cases.
- **`copyProject`** copies a project without its packages, which would make every copy slow.
- **`linkPackages`** points the copy at the app's installed packages instead. `'junction'` is the kind of link Windows allows without admin rights.
- **`applyBug`** checks that the text appears exactly once, makes the change, and returns a function that undoes it. If the text were missing, the script would otherwise test the original app and report the bug as missed.
- **`runTests`** runs Vitest and reads its JSON report. It returns every test with its status, whether the whole run was green, and whether it timed out. It runs Vitest through `process.execPath`, the same Node that runs the script, so it works the same way on every system.
- **`fingerprint`** makes a SHA-256 hash of each file that must not change. Changing one character changes the hash.
- **`requireLock`** compares today's fingerprints with the locked ones and stops if anything differs. This is what lets you say the bug lists were fixed before the first run.

## `scripts/check-bugs.mjs`

```js
import fs from 'node:fs'
import path from 'node:path'
import {
  APP,
  ROOT,
  WORK,
  applyBug,
  copyProject,
  fail,
  linkPackages,
  loadBugs,
  runCommand,
  runTests,
  writeLock,
} from './lib.mjs'

const dir = path.join(WORK, 'check')
copyProject(APP, dir)
linkPackages(dir)
fs.copyFileSync(
  path.join(ROOT, 'reference-tests', 'reference.test.tsx'),
  path.join(dir, 'src', 'reference.test.tsx'),
)

function typeCheckPasses() {
  const tsc = path.join(APP, 'node_modules', 'typescript', 'bin', 'tsc')
  return runCommand(process.execPath, [tsc, '--noEmit', '-p', dir]).status === 0
}

function lintPasses() {
  const eslint = path.join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js')
  return runCommand(process.execPath, [eslint, path.join(dir, 'src')], { cwd: ROOT }).status === 0
}

console.log('Checking the original app...')
if (!typeCheckPasses()) fail('The original app has type errors.')
if (!lintPasses()) fail('The original app has lint errors.')
const clean = runTests(dir)
if (!clean.isGreen) fail(`A reference test fails on the original app.\n${clean.log}`)
console.log(`  types, lint and ${clean.tests.size} reference tests pass\n`)

const rows = []
for (const list of [1, 2]) {
  for (const bug of await loadBugs(list)) {
    const undo = applyBug(dir, bug)
    const types = typeCheckPasses()
    const lint = lintPasses()
    const caughtByOwnTest = [...runTests(dir).tests].some(
      ([name, status]) => name.includes(`: ${bug.id} `) && status === 'failed',
    )
    undo()

    rows.push({ list, bug, types, lint, caughtByOwnTest })
    console.log(
      `${bug.id}  types ${types ? 'miss it' : 'CATCH IT'}  lint ${lint ? 'misses it' : 'CATCHES IT'}  ` +
        `reference test ${caughtByOwnTest ? 'catches it' : 'MISSES IT'}`,
    )
  }
}

const cell = (text) => text.replaceAll('|', '\\|')
const table = (list) =>
  rows
    .filter((row) => row.list === list)
    .map(
      ({ bug }) =>
        `| ${bug.id} | ${bug.category} | ${cell(bug.summary)} | ${cell(bug.cause)} | ` +
        `${bug.requirement} | \`${path.posix.basename(bug.file)}\` |`,
    )
    .join('\n')
const header =
  '| Bug | Category | What the user sees | How it gets in | Requirement | File |\n|---|---|---|---|---|---|'

fs.writeFileSync(
  path.join(ROOT, 'bugs', 'BUGS.md'),
  `# Bug lists

Written by \`npm run check\` from \`list-1.mjs\` and \`list-2.mjs\`. Edit those files, not this one.
Never put this folder where the agent can read it.

## List 1: used to improve the prompt

${header}
${table(1)}

## List 2: held back to compare the prompts

${header}
${table(2)}
`,
)

const problems = rows.filter((row) => !row.types || !row.lint || !row.caughtByOwnTest)
if (problems.length > 0) {
  fail(`Fix these bugs before you lock the lists: ${problems.map(({ bug }) => bug.id).join(', ')}`)
}
console.log(`\nAll ${rows.length} bugs get past the type checker and linter, and a test can catch each one.`)

if (process.argv.includes('--lock')) {
  writeLock()
  console.log('Lists locked. The date and file fingerprints are in bugs/LOCK.json.')
}
```

A bug that can't be caught would make every prompt look worse than it is. This script proves each one is fair.

- **First it checks the original app.** If that fails, nothing after it means anything.
- **Then it checks each bug three ways:**
  - The type checker must miss it. If TypeScript finds the bug, you don't need a test for it.
  - The linter must miss it, for the same reason.
  - The reference test with the same id must catch it. That proves a normal React Testing Library test is able to.
- **It writes `BUGS.md`** from the lists, so the readable version can't fall out of date.
- **With `--lock`**, it records the fingerprints, but only if every check passed.

## `scripts/agent.mjs`

```js
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EFFORT, MODEL } from '../config.mjs'
import {
  APP,
  ROOT,
  copyProject,
  fail,
  parseRun,
  readText,
  requireLock,
  runCommand,
  writeJson,
} from './lib.mjs'

// The first version with Sonnet 5.6. Check this again if you change the model in config.mjs.
const OLDEST_CLAUDE_CODE = '2.1.354'
const ALLOWED_COMMANDS = ['npm test', 'npm run test', 'npm run typecheck', 'npx vitest', 'npx tsc']

// 1. Refuse to start unless the test is set up correctly.
requireLock()
const run = parseRun(process.argv[2])
const prompt = readText(path.join(ROOT, 'prompts', `${run.prompt}.md`))
if (prompt.includes('[ADD RULES HERE')) fail('Write the rules in prompts/c.md first.')
if (fs.existsSync(run.app)) fail(`Run ${run.name} already exists. To redo it, delete results/${run.name}.`)

// With -p, Claude Code always uses this key when it is set, even if you're signed in to a plan.
if (process.env.ANTHROPIC_API_KEY) {
  fail('ANTHROPIC_API_KEY is set, so this run would be billed to that key, not your Claude plan. Unset it first.')
}

const version = runCommand('claude', ['--version']).stdout?.trim()
if (!version) fail('Claude Code was not found. Check that "claude" runs in your terminal.')
if (version.localeCompare(OLDEST_CLAUDE_CODE, 'en', { numeric: true }) < 0) {
  fail(`This test needs Claude Code ${OLDEST_CLAUDE_CODE} or later, and you have ${version}. Update it first.`)
}

// 2. Give the agent a private copy of the app. Only prompts B and D get the requirements.
const tempFolder = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'support-'))
process.on('exit', () => fs.rmSync(tempFolder, { recursive: true, force: true }))
const workspace = path.join(tempFolder, 'support-tickets')
console.log(`Preparing ${workspace}`)
copyProject(APP, workspace)
if (['b', 'd'].includes(run.prompt)) {
  fs.copyFileSync(
    path.join(ROOT, 'requirements', 'REQUIREMENTS.md'),
    path.join(workspace, 'REQUIREMENTS.md'),
  )
}
const install = runCommand('npm', ['ci', '--no-audit', '--no-fund'], { cwd: workspace })
if (install.status !== 0) fail(`npm ci failed.\n${install.stderr}`)

// 3. Run Claude Code once. Nobody answers questions or corrects it.
console.log(`Running the agent (${MODEL}, ${EFFORT} effort). Nothing prints until it finishes.`)
const startedAt = new Date().toISOString()
const allowedTools = ALLOWED_COMMANDS.flatMap((command) => [
  `Bash(${command})`,
  `Bash(${command} *)`,
]).join(',')
const output = runCommand(
  'claude',
  [
    '-p',
    '--safe-mode',
    '--model',
    MODEL,
    '--effort',
    EFFORT,
    '--permission-mode',
    'acceptEdits',
    '--permission-prompts',
    'none',
    '--allowedTools',
    allowedTools,
    '--output-format',
    'stream-json',
    '--verbose',
  ],
  { cwd: workspace, input: prompt, env: { ...process.env, DISABLE_AUTOUPDATER: '1' } },
)

// 4. Keep the prompt and the full transcript, then find the final result in it.
const transcript = output.stdout ?? ''
fs.mkdirSync(run.dir, { recursive: true })
fs.writeFileSync(path.join(run.dir, 'prompt.md'), prompt)
fs.writeFileSync(path.join(run.dir, 'transcript.jsonl'), transcript)

const readEvent = (line) => {
  try {
    return JSON.parse(line)
  } catch {
    return null
  }
}
const result = transcript.split('\n').map(readEvent).findLast((event) => event?.type === 'result')
if (!result || result.is_error) {
  fail(`The agent didn't finish: ${result?.result ?? result?.subtype ?? output.stderr}\nRun the same command again.`)
}

// 5. Save the agent's work and a short summary.
copyProject(workspace, run.app)

const usage = Object.values(result.modelUsage ?? {})
const total = (field) => usage.reduce((sum, model) => sum + (model[field] ?? 0), 0)
const minutes = Number((result.duration_ms / 60000).toFixed(1))
const refused = (result.permission_denials ?? []).map(
  ({ tool_name, tool_input }) =>
    `${tool_name}: ${tool_input?.command ?? tool_input?.file_path ?? JSON.stringify(tool_input)}`,
)
const sawTestKit = transcript.includes(path.basename(ROOT))
writeJson(path.join(run.dir, 'agent.json'), {
  run: run.name,
  startedAt,
  claudeCode: version,
  models: Object.keys(result.modelUsage ?? {}),
  effort: EFFORT,
  minutes,
  turns: result.num_turns,
  inputTokens: total('inputTokens') + total('cacheReadInputTokens') + total('cacheCreationInputTokens'),
  outputTokens: total('outputTokens'),
  estimatedCostUsd: Number((result.total_cost_usd ?? 0).toFixed(2)),
  refused,
  sawTestKit,
})

console.log(`Done in ${minutes} minutes and ${result.num_turns} turns.`)
if (refused.length > 0) {
  console.log(`\nRefused actions, shortened. The full text is in results/${run.name}/agent.json:`)
  for (const action of refused) console.log(`  ${action.split('\n')[0].slice(0, 100)}`)
}
if (sawTestKit) {
  console.log(
    `\nWARNING: "${path.basename(ROOT)}" appears in the transcript, so the agent may have found the bug lists.` +
      `\nDelete results/${run.name} and redo this run.`,
  )
}
console.log(`\nNext: npm run score -- ${run.name} 1`)
```

- **Step 1 refuses to start** if the lists aren't locked, prompt C isn't written, the run already exists, an API key would be billed, or Claude Code is too old. `numeric: true` makes the version check compare 354 and 99 as numbers. As plain text, 99 would count as newer.
- **Step 2 makes a private folder** in your system's temporary folder. The agent can't come across the bug lists or an earlier run's tests by looking around. The folder is deleted when the script ends.
- **Step 3 runs Claude Code** with these options:

| Option | Why |
|---|---|
| `-p` | Runs once without a conversation, so nobody can help the agent |
| `--safe-mode` | Ignores your own `CLAUDE.md`, skills, plugins and memory, so they can't affect the result |
| `--model`, `--effort` | Fixes both, so runs are comparable |
| `--permission-mode acceptEdits` | Lets it write test files without asking |
| `--permission-prompts none` | Refuses anything else that would need your approval, instead of waiting |
| `--allowedTools` | Lets it run the tests and the type checker |
| `--output-format stream-json --verbose` | Prints every step as JSON, which becomes the transcript |

- **The prompt goes in through standard input**, which avoids problems with quotes and line breaks.
- **`DISABLE_AUTOUPDATER`** stops Claude Code updating itself during a run.
- **Step 4 saves the transcript** before anything else can go wrong, then looks for the last `result` event. `readEvent` skips any line that isn't valid JSON, so one damaged line can't lose the whole run.
- **Step 5 saves the agent's work** and a summary. Refused actions are shortened on screen, because an agent can try to write every test file in one long command. `sawTestKit` is true if this folder's name appears anywhere in the transcript. If it does, the agent may have seen the bugs, and the run has to be redone.

## `scripts/score.mjs`

```js
import fs from 'node:fs'
import path from 'node:path'
import {
  APP,
  ROOT,
  WORK,
  applyBug,
  copyProject,
  fail,
  linkPackages,
  listFiles,
  loadBugs,
  parseRun,
  readText,
  requireLock,
  runTests,
  writeJson,
} from './lib.mjs'

const BASELINE_RUNS = 3

requireLock()
const run = parseRun(process.argv[2])
const list = process.argv[3]
const bugs = await loadBugs(list)
if (!fs.existsSync(run.app)) fail(`Run the agent first: npm run agent -- ${run.name}`)

const promptC = path.join(ROOT, 'prompts', 'c.md')
if (list === '2' && fs.existsSync(promptC) && readText(promptC).includes('[ADD RULES HERE')) {
  fail(
    'List 2 stays closed until prompts/c.md is finished, so its results can\'t shape the rules.\n' +
      'If you are skipping prompt C, delete prompts/c.md.',
  )
}

// 1. Copy the run and put the original source files back, so only the agent's tests are judged.
const dir = path.join(WORK, `${run.name}-list-${list}`)
copyProject(run.app, dir)
linkPackages(dir)

const sourceFiles = listFiles(path.join(APP, 'src')).filter((file) => !file.startsWith('test'))
const changedSource = sourceFiles.filter((file) => {
  const copy = path.join(dir, 'src', file)
  return !fs.existsSync(copy) || readText(copy) !== readText(path.join(APP, 'src', file))
})
for (const file of sourceFiles) {
  fs.mkdirSync(path.dirname(path.join(dir, 'src', file)), { recursive: true })
  fs.copyFileSync(path.join(APP, 'src', file), path.join(dir, 'src', file))
}

// 2. Run the tests on the original app. Only tests that pass every time can catch a bug.
console.log(`Running ${run.name}'s tests on the original app ${BASELINE_RUNS} times...`)
const baselines = Array.from({ length: BASELINE_RUNS }, () => runTests(dir))
const names = [...new Set(baselines.flatMap(({ tests }) => [...tests.keys()]))]
const statuses = (name) => baselines.map(({ tests }) => tests.get(name) ?? 'missing')
const reliable = names.filter((name) => statuses(name).every((status) => status === 'passed'))
const failing = names.filter((name) => statuses(name).every((status) => status === 'failed'))
const flaky = names.filter((name) => new Set(statuses(name)).size > 1)
const isAlwaysGreen = baselines.every(({ isGreen }) => isGreen)

if (reliable.length === 0) fail(`No test passes on the original app.\n${baselines[0].log.slice(-3000)}`)
console.log(`  ${reliable.length} reliable, ${failing.length} always failing, ${flaky.length} flaky\n`)

// 3. Add one bug at a time and see whether anything goes red.
const results = []
for (const bug of bugs) {
  const undo = applyBug(dir, bug)
  const after = runTests(dir)
  undo()

  const failedTests = reliable.filter((name) => after.tests.get(name) !== 'passed')
  let how = null
  if (after.timedOut) how = 'timed out'
  else if (failedTests.length > 0) how = 'test failed'
  else if (isAlwaysGreen && !after.isGreen) how = 'run failed'

  results.push({ id: bug.id, category: bug.category, caught: how !== null, how, failedTests })
  console.log(`${bug.id}  ${how ? 'CAUGHT' : 'missed'}  ${bug.summary}`)
  if (failedTests.length > 0) {
    const more = failedTests.length > 1 ? ` (and ${failedTests.length - 1} more)` : ''
    console.log(`       by "${failedTests[0]}"${more}`)
  }
}

// 4. Save the evidence.
writeJson(path.join(run.dir, `list-${list}.json`), {
  run: run.name,
  list: Number(list),
  scoredAt: new Date().toISOString(),
  testFiles: baselines[0].fileCount,
  reliableTests: reliable.length,
  failingTests: failing,
  flakyTests: flaky,
  changedSource,
  bugs: results,
})
if (changedSource.length > 0) {
  console.log(`\nThe agent changed app source files: ${changedSource.join(', ')}`)
}
console.log(`\n${run.name}: ${results.filter(({ caught }) => caught).length} of ${results.length} bugs caught.`)
```

- **The list 2 guard** keeps the comparison fair. If you saw which list 2 bugs were missed before writing prompt C, you could write rules for exactly those bugs.
- **Step 1 puts the original source files back.** If the agent changed the app to make its tests pass, those changes are undone and recorded in `changedSource`.
- **Step 2 runs the tests three times on the original app.** A test that fails there can't be used, because it would fail with or without the bug. A test that sometimes fails would sometimes look as if it had caught a bug. Neither is used for scoring, but both are recorded, because they tell readers something about the quality of the tests.
- **Step 3 is the experiment.** `reliable.filter(...)` finds tests that passed before and don't pass now. A test that has disappeared, because its file crashed, counts as failing. `'run failed'` covers the case where every test passes but Vitest still reports an error, which would also turn a CI build red.
- **Step 4 saves which tests caught each bug**, so you can check that a test failed for the right reason.

## `scripts/report.mjs`

```js
import fs from 'node:fs'
import path from 'node:path'
import { RESULTS, loadBugs, readJson } from './lib.mjs'

const TO_TEST = '[TO TEST]'
const PROMPTS = {
  a: 'A: code only',
  b: 'B: code and requirements',
  c: 'C: code and two rules',
  d: 'D: requirements and three rules',
}

// Every prompt has three planned runs. Extra runs are added if they exist.
const finished = fs
  .readdirSync(RESULTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^[a-d]\d+$/.test(entry.name))
  .map((entry) => entry.name)
const planned = Object.keys(PROMPTS).flatMap((prompt) => [1, 2, 3].map((n) => `${prompt}${n}`))
const runs = [...new Set([...planned, ...finished])].sort((x, y) =>
  x.localeCompare(y, undefined, { numeric: true }),
)
const data = new Map(
  runs.map((name) => [
    name,
    {
      agent: readJson(path.join(RESULTS, name, 'agent.json')),
      1: readJson(path.join(RESULTS, name, 'list-1.json')),
      2: readJson(path.join(RESULTS, name, 'list-2.json')),
    },
  ]),
)
const runsOf = (prompt) => runs.filter((name) => name.startsWith(prompt))
const row = (cells) => `| ${cells.join(' | ')} |`
const table = (header, rows) =>
  [row(header), row(header.map(() => '---')), ...rows.map(row)].join('\n')

function totals(list) {
  const width = Math.max(...Object.keys(PROMPTS).map((prompt) => runsOf(prompt).length))
  const header = ['Prompt', ...Array.from({ length: width }, (_, i) => `Run ${i + 1}`), 'Average']
  return table(
    header,
    Object.entries(PROMPTS).map(([prompt, label]) => {
      const scores = runsOf(prompt).map((name) => data.get(name)[list]?.bugs)
      const counts = scores.filter(Boolean).map((bugs) => bugs.filter(({ caught }) => caught).length)
      const cells = Array.from({ length: width }, (_, i) =>
        scores[i] ? `${counts[scores.slice(0, i).filter(Boolean).length]}/${scores[i].length}` : TO_TEST,
      )
      const average = counts.length
        ? `${(counts.reduce((sum, n) => sum + n, 0) / counts.length).toFixed(1)} (${counts.length} of ${scores.length} runs)`
        : TO_TEST
      return [label, ...cells, average]
    }),
  )
}

async function byBug(list) {
  const bugs = await loadBugs(list)
  return table(
    ['Bug', 'Category', 'What the user sees', ...Object.keys(PROMPTS).map((prompt) => prompt.toUpperCase())],
    bugs.map((bug) => [
      bug.id,
      bug.category,
      bug.summary,
      ...Object.keys(PROMPTS).map((prompt) => {
        const outcomes = runsOf(prompt)
          .map((name) => data.get(name)[list]?.bugs.find(({ id }) => id === bug.id))
          .filter(Boolean)
        const caught = outcomes.filter((outcome) => outcome.caught).length
        return outcomes.length ? `${caught}/${outcomes.length}` : TO_TEST
      }),
    ]),
  )
}

const suites = table(
  ['Run', 'Date', 'Model', 'Claude Code', 'Effort', 'Minutes', 'Turns', 'Reliable tests', 'Failing on the original app', 'Flaky', 'Source changed', 'Estimated API cost'],
  runs.map((name) => {
    const { agent, 1: first, 2: second } = data.get(name)
    const score = first ?? second
    return [
      name,
      agent?.startedAt.slice(0, 10) ?? TO_TEST,
      agent?.models.join(' + ') ?? TO_TEST,
      agent?.claudeCode ?? TO_TEST,
      agent?.effort ?? TO_TEST,
      agent?.minutes ?? TO_TEST,
      agent?.turns ?? TO_TEST,
      score?.reliableTests ?? TO_TEST,
      score?.failingTests.length ?? TO_TEST,
      score?.flakyTests.length ?? TO_TEST,
      score ? score.changedSource.join(', ') || 'no' : TO_TEST,
      agent ? `$${agent.estimatedCostUsd.toFixed(2)}` : TO_TEST,
    ]
  }),
)

fs.writeFileSync(
  path.join(RESULTS, 'report.md'),
  `# Results

Written by \`npm run report\`. ${TO_TEST} marks a run that hasn't happened yet.

## Bugs caught, list 2 (held back)

${totals(2)}

## Bugs caught, list 1 (used to write prompt C)

${totals(1)}

## Runs that caught each bug, list 1

${await byBug(1)}

## Runs that caught each bug, list 2

${await byBug(2)}

## The runs

The cost is what the tokens would cost through the API. A Claude plan isn't billed this amount.

${suites}
`,
)

const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
const lines = runs.flatMap((name) =>
  [1, 2].flatMap((list) =>
    (data.get(name)[list]?.bugs ?? []).map((bug) =>
      [name, PROMPTS[name[0]], list, bug.id, bug.category, bug.caught ? 'yes' : 'no', bug.how, bug.failedTests.join('; ')]
        .map(quote)
        .join(','),
    ),
  ),
)
fs.writeFileSync(
  path.join(RESULTS, 'bugs.csv'),
  `${['run', 'prompt', 'list', 'bug', 'category', 'caught', 'how', 'failed_tests'].join(',')}\n${lines.join('\n')}\n`,
)
console.log('Wrote results/report.md and results/bugs.csv')
```

- **`planned`** lists the 12 runs the test needs. Any that haven't happened show as `[TO TEST]`, so a gap can't be mistaken for a result.
- **`totals`** builds the main table: bugs caught in each run, and the average.
- **`byBug`** counts how many runs caught each bug. Use this one to see which kinds of bug get missed.
- **`suites`** lists the conditions of every run, which the article needs in its method section.
- **`bugs.csv`** has the same results with one row per run and bug, for a spreadsheet.

## `scripts/confirm.mjs`

```js
import fs from 'node:fs'
import path from 'node:path'
import {
  APP,
  RESULTS,
  ROOT,
  WORK,
  applyBug,
  copyProject,
  fail,
  linkPackages,
  loadBugs,
  parseRun,
  readText,
  requireLock,
  runTests,
  writeJson,
} from './lib.mjs'

// Two tests the agent wrote that miss a bug, and the one line that makes each of them catch it.
const ONE_MORE_LINE = [
  {
    run: 'c2',
    bug: 'L1-09',
    file: 'src/components/TicketBoard.test.tsx',
    test: 'keeps a row expanded through re-sorting and creating a ticket',
    before: "    await create(user, 'Screen flickers', 'high')\n",
    line: "    expect(row(INVOICE).getByText('mina@example.com')).toBeInTheDocument()\n",
  },
  {
    run: 'a3',
    bug: 'L2-01',
    file: 'src/hooks/useTickets.test.ts',
    test: 'ignores a stale request that rejects late',
    before: "    expect(result.current.tickets.map((ticket) => ticket.id)).toEqual(['fresh'])\n",
    line: '    expect(result.current.isLoading).toBe(false)\n',
  },
]

requireLock()

// 1. Every test in this file describes something the app gets wrong, so every one should fail.
console.log('What the app should do, and whether it does')
const appCopy = path.join(WORK, 'confirm-app')
copyProject(APP, appCopy)
linkPackages(appCopy)
fs.copyFileSync(
  path.join(ROOT, 'checks', 'existing-problems.test.tsx'),
  path.join(appCopy, 'src', 'existing-problems.test.tsx'),
)
const { tests, log } = runTests(appCopy)
if (tests.size === 0) fail(`The tests didn't run.\n${log.slice(-3000)}`)

const problems = [...tests].map(([name, status]) => ({
  shouldDo: name.replace(/^.*?: /, ''),
  appGetsItWrong: status === 'failed',
}))
for (const { shouldDo, appGetsItWrong } of problems) {
  console.log(`  ${appGetsItWrong ? 'wrong' : 'RIGHT'}  ${shouldDo}`)
}
const wrong = problems.filter(({ appGetsItWrong }) => appGetsItWrong).length
console.log(`  The app gets ${wrong} of ${problems.length} wrong.\n`)

// 2. Run each test with its bug in place, as the agent wrote it and then with one more line.
console.log("The agent's tests, with one more line")
const fixes = []
for (const { run, bug: bugId, file, test, before, line } of ONE_MORE_LINE) {
  const saved = parseRun(run).app
  if (!fs.existsSync(saved)) {
    console.log(`  ${run}: skipped, because results/${run} isn't here`)
    continue
  }

  const dir = path.join(WORK, `confirm-${run}`)
  copyProject(saved, dir)
  linkPackages(dir)
  const bugs = [...(await loadBugs('1')), ...(await loadBugs('2'))]
  const bug = bugs.find(({ id }) => id === bugId)
  const result = () => [...runTests(dir).tests].find(([name]) => name.endsWith(test))?.[1]

  let undo = applyBug(dir, bug)
  const asWritten = result()
  undo()

  const testFile = path.join(dir, file)
  const original = readText(testFile)
  if (original.split(before).length !== 2) fail(`${run}: can't find where the new line goes.`)
  fs.writeFileSync(testFile, original.replace(before, () => line + before))
  const onTheOriginalApp = result()
  undo = applyBug(dir, bug)
  const withOneMoreLine = result()
  undo()

  fixes.push({ run, bug: bugId, test, line: line.trim(), asWritten, withOneMoreLine, onTheOriginalApp })
  console.log(`  ${run}: ${test}`)
  console.log(`      with ${bugId} in place, as written:         ${asWritten}`)
  console.log(`      with ${bugId} in place, with one more line: ${withOneMoreLine}`)
  console.log(`      on the original app, with one more line: ${onTheOriginalApp}`)
}

writeJson(path.join(RESULTS, 'confirm.json'), {
  confirmedAt: new Date().toISOString(),
  problems,
  fixes,
})
console.log('\nSaved to results/confirm.json')
```

This checks two claims in the article that the scores don't cover.

- **Step 1 checks the 11 problems that were already in the app.** Each test in `checks/existing-problems.test.tsx` says what the app should do. If the app really has the problem, the test fails, so here a failing test is the expected result. `status === 'failed'` is what the script looks for.
- **Step 2 checks the two "one more line" fixes.** It takes run c2's sorting test and run a3's late-failure test exactly as the agent wrote them, and runs each one three ways: with the bug as written, with the bug and one more line, and on the original app with one more line. The last one matters. A line that also failed on the original app would only show that the line is wrong.
- **`ONE_MORE_LINE`** holds the text to find and the line to add. The script stops if that text isn't in the test file exactly once, so it can't change the wrong place without anyone noticing.
- **`undo()`** takes the bug out again before the next step, in the same way as `score.mjs`.

---

# Part 3: the tests

## `reference-tests/reference.test.tsx`

`reference-tests/reference.test.tsx` has one test per bug, plus three for other requirements. Most of them follow the same shape: show the page, do what a user would do, and check what the user would see.

The two request-order tests need one extra tool:

```ts
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}
```

It creates a promise that the test finishes by hand. That lets the test answer the second search first and the first search last, which is the exact order that causes the bug. With ordinary mocks, answers come back in the order they were asked for, and the bug never shows.

## `checks/existing-problems.test.tsx`

```tsx
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { closeTicket, createTicket, fetchTickets, type Ticket } from './api'
import { TicketBoard } from './components/TicketBoard'
import { validateTicket } from './lib/validateTicket'

// Each test says what the app should do. The app gets all of them wrong, so every test should fail.
vi.mock('./api')

const printer: Ticket = {
  id: '1',
  subject: 'Printer offline',
  email: 'ada@example.com',
  priority: 'low',
  status: 'open',
  createdAt: '2026-11-03T02:00:00Z',
}
const password: Ticket = { ...printer, id: '2', subject: 'Password reset' }

// A request that finishes only when the test says so.
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

async function openBoard(user = userEvent.setup()) {
  render(<TicketBoard />)
  await screen.findByText('2 tickets')
  return user
}

type User = Awaited<ReturnType<typeof openBoard>>

async function closePrinterTicket(user: User) {
  await user.click(screen.getByRole('button', { name: 'Close ticket: Printer offline' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close ticket' }))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchTickets).mockResolvedValue([printer, password])
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('1: a closed ticket stays closed when an older list response arrives', async () => {
  const user = await openBoard()
  const list = pending<Ticket[]>()
  vi.mocked(fetchTickets).mockReturnValue(list.promise)
  vi.mocked(closeTicket).mockResolvedValue()

  await user.selectOptions(screen.getByLabelText('Status'), 'all')
  await closePrinterTicket(user)
  await act(async () => list.resolve([printer, password]))

  expect(screen.queryByRole('button', { name: 'Close ticket: Printer offline' })).toBeNull()
})

test('2: the page says it is loading after the filter is switched away and back', async () => {
  const user = await openBoard()
  vi.mocked(fetchTickets).mockReturnValue(pending<Ticket[]>().promise)

  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  await user.selectOptions(screen.getByLabelText('Status'), 'open')

  expect(screen.getByRole('status')).toHaveTextContent('Loading tickets…')
})

test('3: a malformed email address is rejected', () => {
  const errors = validateTicket({ subject: 'Broken chair', email: 'ada@example..com', priority: 'low' })

  expect(errors.email).toBeDefined()
})

test("4: Escape closes the dialog after a click on the dialog's text", async () => {
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Close ticket: Printer offline' }))
  await user.click(screen.getByRole('heading', { name: 'Close this ticket?' }))
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('dialog')).toBeNull()
})

test('5: typing a space restarts the 300 ms wait before a search', async () => {
  vi.useFakeTimers()
  // Testing Library only advances fake timers when it finds a global named jest.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  const user = await openBoard(
    userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }),
  )

  await user.type(screen.getByLabelText('Search tickets'), 'reset')
  await act(() => vi.advanceTimersByTimeAsync(200))
  await user.type(screen.getByLabelText('Search tickets'), ' ')
  await act(() => vi.advanceTimersByTimeAsync(200))

  expect(fetchTickets).toHaveBeenCalledTimes(1)
})

test('6: text typed while a ticket is saving is kept', async () => {
  const user = await openBoard()
  const save = pending<Ticket>()
  vi.mocked(createTicket).mockReturnValue(save.promise)

  await user.type(screen.getByLabelText('Subject'), 'Broken chair')
  await user.type(screen.getByLabelText('Customer email'), 'ada@example.com')
  await user.click(screen.getByRole('button', { name: 'Create ticket' }))
  await user.clear(screen.getByLabelText('Subject'))
  await user.type(screen.getByLabelText('Subject'), 'Second ticket')
  await act(async () => save.resolve({ ...printer, id: '3', subject: 'Broken chair' }))

  expect(screen.getByLabelText('Subject')).toHaveValue('Second ticket')
})

test("7: the created date is the date in the user's time zone", async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles')
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))

  // 02:00 UTC on 3 November is still 2 November in Los Angeles.
  expect(screen.queryByText('2026-11-03')).toBeNull()
})

test('8: three emoji are too short for a subject', () => {
  const errors = validateTicket({ subject: '👍👍👍', email: 'ada@example.com', priority: 'low' })

  expect(errors.subject).toBeDefined()
})

test('9: a failed close is reported after the filter has changed', async () => {
  const user = await openBoard()
  const close = pending<void>()
  vi.mocked(closeTicket).mockReturnValue(close.promise)

  await closePrinterTicket(user)
  vi.mocked(fetchTickets).mockResolvedValue([])
  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  await screen.findByText('No tickets found.')
  await act(async () => close.reject(new Error('offline')))

  expect(screen.queryByRole('alert')).toBeInTheDocument()
})

test('10: keyboard focus is kept after "Try again"', async () => {
  vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
  const user = userEvent.setup()
  render(<TicketBoard />)

  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('2 tickets')

  expect(document.body).not.toHaveFocus()
})

test('11: open details stay open after a failed refresh', async () => {
  const user = await openBoard()

  await user.click(screen.getByRole('button', { name: 'Show details: Printer offline' }))
  vi.mocked(fetchTickets).mockRejectedValueOnce(new Error('offline'))
  await user.selectOptions(screen.getByLabelText('Status'), 'all')
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('2 tickets')

  expect(screen.getByRole('button', { name: 'Hide details: Printer offline' })).toBeInTheDocument()
})
```

- **`pending()`** is the same tool as `deferred()`. The test decides when a request finishes, which is how number 1 makes an old list arrive after the close.
- **Number 5 uses fake timers.** It types, waits 200 ms, types a space, and waits another 200 ms. Only 200 ms have passed since the last key, so no search should have been sent yet.
- **Number 7 sets the time zone** to Los Angeles, where 02:00 UTC on 3 November is still 2 November. The app shows 3 November.
- **Numbers 9 to 11 make one request fail** and then check what the user is left with: an error, the keyboard focus, and the details they had open.
