# Support tickets: requirements

## Finding tickets

1. The list loads open tickets when the page opens. The status filter can show open, closed or all tickets.
2. Search waits until typing has paused for 300 ms, then sends one request. Spaces before and after the search text are ignored.
3. The list always reflects the latest search and status filter. A response to an earlier request changes nothing on the page.
4. While a request is running, the page says "Loading tickets…" and any earlier results stay on screen. When it finishes, the page gives the number of tickets ("1 ticket", "2 tickets") or says "No tickets found."
5. If loading fails, the page says "Could not load tickets." and offers a "Try again" button. A successful retry replaces the message with the list.
6. Tickets can be sorted by newest first or by priority: high, then normal, then low. Tickets with the same priority are shown newest first.
7. Each ticket can be expanded to show the customer's email and the date it was created. Changing the sort order doesn't change which tickets are expanded.

## Closing a ticket

8. Each open ticket has a button that screen readers announce as "Close ticket:" followed by the subject. Closed tickets say "Closed" and can't be closed again.
9. The button opens a confirmation dialog. Nothing is sent until the user confirms.
10. The dialog can be used with the keyboard alone. Focus starts on Cancel. Tab and Shift+Tab stay inside the dialog. Escape cancels. After cancelling, focus returns to the button that opened the dialog.
11. After confirming, the ticket shows as closed straight away and focus moves to its subject.
12. If the request to close it fails, the ticket goes back to open and says "Could not close this ticket." The message goes away when the user tries again.

## Creating a ticket

13. The subject must be 5 to 80 characters long, not counting spaces before and after it. The customer email must be a valid address.
14. Errors appear next to their field after the first attempt to submit, and disappear as soon as the value is valid. Each error is linked to its field, so screen readers announce them together.
15. Submitting an invalid form sends nothing and moves focus to the first field with an error.
16. While a ticket is being created, the button says "Creating…" and can't be pressed again.
17. When it succeeds, the form is cleared, says "Ticket created." and the list reloads.
18. If creating the ticket fails, the form keeps what the user typed, says "Could not create the ticket. Try again." and can be submitted again.
