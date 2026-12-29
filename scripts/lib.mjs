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
