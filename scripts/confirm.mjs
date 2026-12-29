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
