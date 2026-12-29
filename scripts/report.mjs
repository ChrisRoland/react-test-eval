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
