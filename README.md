# Evaluating AI-generated unit tests in React with seeded bugs

How many bugs do an AI agent's tests catch in a small React app? This repo has the app, 20 seeded bugs, four prompts, all 12 runs and the scripts that score them.

The write-up is here: [ADD ARTICLE LINK]

## Results

| Prompt | What the agent got | Seeded bugs caught in each run, of 20 | Existing problems reported in each run, of 11 |
|---|---|---|---|
| A | The code | 19, 19, 18 | 1, 1, 1 |
| B | The code and the written requirements | 20, 18, 20 | 4, 4, 3 |
| C | The code and two rules | 17, 18, 19 | 6, 7, 6 |
| D | The code, the requirements and three rules | 20, 20, 20 | 10, 10, 11 |

Prompt D was written after the other runs were scored on both bug lists, so its first number isn't a fair comparison.

Every run used Claude Code 2.1.358 with Claude Sonnet 5.6 at medium effort, on 28 and 29 December 2026. `results/report.md` has the details of each run.

## What's in here

| Folder | Contents |
|---|---|
| `app/` | The React app |
| `requirements/` | The 18 requirements that prompts B and D include |
| `prompts/` | The four prompts |
| `bugs/` | Both lists of ten bugs, and the lock file with the date and a fingerprint of each locked file |
| `reference-tests/` | One test per seeded bug, which shows the bug can be caught |
| `checks/` | One test for each of the 11 existing problems |
| `results/` | What each run produced |
| `scripts/` | The code that runs and scores everything. `WALKTHROUGH.md` explains it |

Each folder in `results/` has the exact prompt, the transcript, the app with the agent's tests, and the bugs those tests caught.

## Check the results yourself

You need Node 22.22.2 or later in version 22, 24.15 or later in version 24, or version 26 and up. You don't need Claude Code for this part.

```
npm run setup
npm run confirm
npm run score -- c2 1
```

- `npm run confirm` runs the 11 tests in `checks/`, which the app should fail. Then it takes two of the agent's tests that miss a bug and shows that one more line makes each of them catch it.
- `npm run score -- c2 1` scores run c2 on bug list 1 again. Any run name and list number works.

To see the app, run `npm run dev --prefix app`.

## Run it again

You need Claude Code 2.1.354 or later, signed in with a Claude plan. `ANTHROPIC_API_KEY` must not be set, because Claude Code would bill that key instead.

```
npm run agent -- a4
npm run score -- a4 1
npm run score -- a4 2
npm run report
```

The letter picks the prompt and the number is the run. To use your own bugs, edit `bugs/list-1.mjs` and `bugs/list-2.mjs`, change the matching tests in `reference-tests/`, then run `npm run lock`. The scripts stop if a locked file changes afterwards.

This has been run on macOS and Linux. It hasn't been tested on Windows.

## How a bug counts as caught

1. The agent's tests run three times on the original app. Only tests that pass all three times count.
2. The script adds one bug and runs the tests again.
3. The bug is caught if a test that counted now fails, the test run crashes, or the run times out.

In these 12 runs, every caught bug made at least one test fail.

## Problems that were already in the app

The app was meant to be correct. The runs turned up 11 problems. The app stays as it is, because changing it would mean redoing every run.

| # | What goes wrong | Requirement | Reported by |
|---|---|---|---|
| 1 | Close a ticket while the list is loading, and the older response shows it as open again | 11 | b1, b2, b3, c1, c2, d1, d2, d3 |
| 2 | Switch the status filter away and back quickly, and the page shows the old result or the old error instead of "Loading tickets…" | 4 | b1, b2, b3, d1, d2, d3 |
| 3 | Addresses such as `ada@example..com` are accepted | 13 | b1, b2, b3, d1, d2, d3 |
| 4 | Click the dialog's text or the dimmed background, and Escape no longer closes the dialog | 10 | b1, b2, c1, c2, c3, d1, d2, d3 |
| 5 | Typing a space doesn't restart the 300 ms wait before a search | 2 | d1, d2, d3 |
| 6 | Text typed while a ticket is saving is erased when the save finishes | Not clearly covered | a1\*, a2\*, a3\*, c1, c2, c3, d1, d2, d3 |
| 7 | The created date is the UTC date, so it can be a day off | Not clearly covered | c1, c2, c3, d1\*, d2, d3 |
| 8 | An emoji counts as two or more characters, so three of them pass the five-character minimum | Not clearly covered | c1, c2, c3, d1, d2, d3 |
| 9 | Change the filter before a failed close comes back, and the error is never shown | Not clearly covered | c2, c3, d1, d2, d3 |
| 10 | Keyboard focus is lost after pressing "Try again" | Not clearly covered | c2, c3, d1\*, d2, d3 |
| 11 | Open details collapse after a failed refresh | Not clearly covered | c1, d3 |

\* Mentioned in the closing message, with no test. Every other report came with a test marked as an expected failure, so the suites stay green.

Runs b1 and b2 raised number 7 as an open question, and d2 did the same with number 11. Those aren't counted.

## What this test can't show

- It covers one small app, one agent, one model and three runs per prompt. Small differences between prompts may be chance.
- The rules in prompt C were written after the first six runs were scored on list 1. The rules in prompt D were written after the first nine were scored on both lists. D hasn't been tried on another app.
- Counting the existing problems wasn't planned before the first runs. Prompt A never asks for problems, and there may be more than these 11.
- The requirements cover every seeded bug. Real requirements usually leave things out.
- The bugs were seeded, not collected from real incidents.
- The app, requirements, bug lists and scripts were made with Claude's help. A Claude agent may find these bugs easier than bugs from another source.
- The tests run in jsdom, not a real browser, so layout and visual bugs are out of scope.
