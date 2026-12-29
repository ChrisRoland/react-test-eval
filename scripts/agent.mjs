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
