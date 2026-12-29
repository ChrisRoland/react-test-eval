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
