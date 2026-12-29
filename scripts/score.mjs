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
