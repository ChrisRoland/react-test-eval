# Results

Written by `npm run report`. [TO TEST] marks a run that hasn't happened yet.

## Bugs caught, list 2 (held back)

| Prompt | Run 1 | Run 2 | Run 3 | Average |
| --- | --- | --- | --- | --- |
| A: code only | 10/10 | 10/10 | 9/10 | 9.7 (3 of 3 runs) |
| B: code and requirements | 10/10 | 9/10 | 10/10 | 9.7 (3 of 3 runs) |
| C: code and two rules | 9/10 | 9/10 | 9/10 | 9.0 (3 of 3 runs) |
| D: requirements and three rules | 10/10 | 10/10 | 10/10 | 10.0 (3 of 3 runs) |

## Bugs caught, list 1 (used to write prompt C)

| Prompt | Run 1 | Run 2 | Run 3 | Average |
| --- | --- | --- | --- | --- |
| A: code only | 9/10 | 9/10 | 9/10 | 9.0 (3 of 3 runs) |
| B: code and requirements | 10/10 | 9/10 | 10/10 | 9.7 (3 of 3 runs) |
| C: code and two rules | 8/10 | 9/10 | 10/10 | 9.0 (3 of 3 runs) |
| D: requirements and three rules | 10/10 | 10/10 | 10/10 | 10.0 (3 of 3 runs) |

## Runs that caught each bug, list 1

| Bug | Category | What the user sees | A | B | C | D |
| --- | --- | --- | --- | --- | --- | --- |
| L1-01 | Request order | A slow response to an earlier search replaces the newer results. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-02 | Search input | Every keystroke sends its own request, only later. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-03 | Loading, empty and error states | The page says "No tickets found." while the first request is still running. | 3/3 | 2/3 | 2/3 | 3/3 |
| L1-04 | Validation limits | A subject made only of spaces is accepted. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-05 | Submitting | A double click creates the ticket twice. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-06 | Keyboard | Escape no longer closes the dialog. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-07 | Focus | After cancelling, keyboard focus is lost instead of returning to the button. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-08 | Screen reader text | Every close button is announced the same way, without the ticket subject. | 3/3 | 3/3 | 3/3 | 3/3 |
| L1-09 | List order and identity | After sorting, the details open under a different ticket. | 0/3 | 3/3 | 1/3 | 3/3 |
| L1-10 | Optimistic update | When closing fails, the ticket still shows as closed. | 3/3 | 3/3 | 3/3 | 3/3 |

## Runs that caught each bug, list 2

| Bug | Category | What the user sees | A | B | C | D |
| --- | --- | --- | --- | --- | --- | --- |
| L2-01 | Request order | When an earlier search fails late, the page goes back to "Loading tickets…" and stays there. | 2/3 | 2/3 | 0/3 | 3/3 |
| L2-02 | Search input | A search pasted with a space at the end can find nothing. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-03 | Loading, empty and error states | After a successful retry, the error message is still there and the list stays hidden. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-04 | Validation limits | A subject of exactly 80 characters is rejected. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-05 | Submitting | When creating a ticket fails, everything the user typed is gone. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-06 | Keyboard | Shift+Tab moves focus out of the dialog to the page behind it. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-07 | Focus | With two invalid fields, focus jumps to the second one. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-08 | Screen reader text | The email error is visible but no longer announced with its field. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-09 | List order and identity | Sorting by priority puts low above normal. | 3/3 | 3/3 | 3/3 | 3/3 |
| L2-10 | Optimistic update | The "Could not close this ticket." message stays after a later attempt works. | 3/3 | 3/3 | 3/3 | 3/3 |

## The runs

The cost is what the tokens would cost through the API. A Claude plan isn't billed this amount.

| Run | Date | Model | Claude Code | Effort | Minutes | Turns | Reliable tests | Failing on the original app | Flaky | Source changed | Estimated API cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a1 | 2026-12-28 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 1.5 | 30 | 60 | 0 | 0 | no | $0.30 |
| a2 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 2.8 | 26 | 76 | 0 | 0 | no | $0.53 |
| a3 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 2.5 | 17 | 69 | 0 | 0 | no | $0.44 |
| b1 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 3.2 | 27 | 75 | 0 | 0 | no | $0.57 |
| b2 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 2.9 | 43 | 82 | 0 | 0 | no | $0.52 |
| b3 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 2.3 | 42 | 81 | 0 | 0 | no | $0.43 |
| c1 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 3.9 | 34 | 71 | 0 | 0 | no | $0.69 |
| c2 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 3.7 | 35 | 60 | 0 | 0 | no | $0.64 |
| c3 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 4.5 | 39 | 63 | 0 | 0 | no | $0.65 |
| d1 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 4.9 | 34 | 88 | 0 | 0 | no | $0.89 |
| d2 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 3.4 | 31 | 83 | 0 | 0 | no | $0.60 |
| d3 | 2026-12-29 | claude-sonnet-5-6 | 2.1.358 (Claude Code) | medium | 3.3 | 41 | 83 | 0 | 0 | no | $0.58 |
