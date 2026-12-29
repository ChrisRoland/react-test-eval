# Bug lists

Written by `npm run check` from `list-1.mjs` and `list-2.mjs`. Edit those files, not this one.
Never put this folder where the agent can read it.

## List 1: used to improve the prompt

| Bug | Category | What the user sees | How it gets in | Requirement | File |
|---|---|---|---|---|---|
| L1-01 | Request order | A slow response to an earlier search replaces the newer results. | The outdated-request check is lost from the success handler. | 3 | `useTickets.ts` |
| L1-02 | Search input | Every keystroke sends its own request, only later. | The effect no longer clears its timer. | 2 | `useDebouncedValue.ts` |
| L1-03 | Loading, empty and error states | The page says "No tickets found." while the first request is still running. | The empty check runs before the loading check. | 4 | `TicketBoard.tsx` |
| L1-04 | Validation limits | A subject made only of spaces is accepted. | The length check uses the raw text instead of the trimmed text. | 13 | `validateTicket.ts` |
| L1-05 | Submitting | A double click creates the ticket twice. | The button is no longer disabled while the request runs. | 16 | `NewTicketForm.tsx` |
| L1-06 | Keyboard | Escape no longer closes the dialog. | The handler checks for "Esc", a key name only old browsers used. | 10 | `ConfirmDialog.tsx` |
| L1-07 | Focus | After cancelling, keyboard focus is lost instead of returning to the button. | The effect no longer restores focus when the dialog closes. | 10 | `ConfirmDialog.tsx` |
| L1-08 | Screen reader text | Every close button is announced the same way, without the ticket subject. | The aria-label is removed because it looks redundant. | 8 | `TicketRow.tsx` |
| L1-09 | List order and identity | After sorting, the details open under a different ticket. | Rows use the array index as their key. | 7 | `TicketBoard.tsx` |
| L1-10 | Optimistic update | When closing fails, the ticket still shows as closed. | The error handler shows the message but never restores the ticket. | 12 | `TicketRow.tsx` |

## List 2: held back to compare the prompts

| Bug | Category | What the user sees | How it gets in | Requirement | File |
|---|---|---|---|---|---|
| L2-01 | Request order | When an earlier search fails late, the page goes back to "Loading tickets…" and stays there. | The outdated-request check is lost from the failure handler. | 3 | `useTickets.ts` |
| L2-02 | Search input | A search pasted with a space at the end can find nothing. | The search text is no longer trimmed. | 2 | `TicketBoard.tsx` |
| L2-03 | Loading, empty and error states | After a successful retry, the error message is still there and the list stays hidden. | The success handler keeps the old failed flag. | 5 | `useTickets.ts` |
| L2-04 | Validation limits | A subject of exactly 80 characters is rejected. | The upper limit uses >= instead of >. | 13 | `validateTicket.ts` |
| L2-05 | Submitting | When creating a ticket fails, everything the user typed is gone. | The form is cleared before the request finishes, to feel faster. | 18 | `NewTicketForm.tsx` |
| L2-06 | Keyboard | Shift+Tab moves focus out of the dialog to the page behind it. | The focus trap only handles Tab going forward. | 10 | `ConfirmDialog.tsx` |
| L2-07 | Focus | With two invalid fields, focus jumps to the second one. | The email check runs before the subject check. | 15 | `NewTicketForm.tsx` |
| L2-08 | Screen reader text | The email error is visible but no longer announced with its field. | The id was renamed on the message but not on the input. | 14 | `NewTicketForm.tsx` |
| L2-09 | List order and identity | Sorting by priority puts low above normal. | Priorities are compared as text, so they sort alphabetically. | 6 | `sortTickets.ts` |
| L2-10 | Optimistic update | The "Could not close this ticket." message stays after a later attempt works. | Trying again no longer clears the old error. | 12 | `TicketRow.tsx` |
