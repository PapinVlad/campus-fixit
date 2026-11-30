// Deployment agent (Week 8), adapted from Create React App (build/) to Vite (dist/).
//
// It works in a loop: observe → decide → act.
// - observe: `state` records what is known so far (tests passed? site healthy?).
// - decide:  `decide(state)` picks the next action and says why.
// - act:     one small tool runs and returns { ok, reason }.
// Every decision and every result is logged by notify().
//
// Guardrail: at most MAX_ROLLBACKS automatic rollbacks per run. If production
// is still unhealthy after that, the agent stops and asks a human.
//
// Run by .github/workflows/deploy-agent.yml on every push to main:
//   node agent.js
// Needs VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID (secrets) and
// PRODUCTION_URL (e.g. https://campus-fixit-pink.vercel.app).

import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const MAX_ROLLBACKS = 1
// "/" and a deep link: the deep link only works while vercel.json sends every
// path to index.html, so it catches a broken SPA rewrite.
export const HEALTH_PATHS = ['/', '/reports']
const MAX_STEPS = 20

// ---------------------------------------------------------------------------
// notify: log every decision and result (and add it to the GitHub job page)
// ---------------------------------------------------------------------------
export function notify(message) {
  const line = `[agent ${new Date().toISOString()}] ${message}`
  console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${message}\n`)
  }
}

// Runs a command; `capture` keeps stdout (for the deployment URL) instead of
// printing it.
function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    // npm and vercel are .cmd files on Windows.
    shell: process.platform === 'win32',
  })
  return { ok: result.status === 0, stdout: result.stdout ?? '' }
}

// The CLI reads VERCEL_TOKEN from the environment by itself (Vercel's advice
// for CI: a --token argument can show up in logs). --scope names the team
// that owns the project; without it `vercel promote` looked in the personal
// account and failed with "User not found".
export function vercelArgs(args, env = process.env) {
  if (!env.VERCEL_TOKEN) return { problem: 'VERCEL_TOKEN is not set' }
  if (!env.VERCEL_ORG_ID) return { problem: 'VERCEL_ORG_ID is not set' }
  return { args: [...args, '--scope', env.VERCEL_ORG_ID] }
}

function vercel(args, options) {
  const { problem, args: fullArgs } = vercelArgs(args)
  if (problem) return { ok: false, stdout: '', problem }
  return run('vercel', fullArgs, options)
}

// ---------------------------------------------------------------------------
// Tools: each does one job and returns { ok, reason }
// ---------------------------------------------------------------------------
export function runTests() {
  return run('npm', ['test']).ok
    ? { ok: true, reason: 'All tests passed' }
    : { ok: false, reason: 'Tests failed' }
}

export function lintCode() {
  return run('npm', ['run', 'lint']).ok
    ? { ok: true, reason: 'No lint errors' }
    : { ok: false, reason: 'Lint errors' }
}

export function buildApp() {
  return run('npm', ['run', 'build']).ok
    ? { ok: true, reason: 'Vite build written to dist/' }
    : { ok: false, reason: 'Build failed' }
}

// The build must contain what makes the app a PWA.
export function checkPWA(distDir = 'dist') {
  const manifestPath = join(distDir, 'manifest.webmanifest')
  if (!existsSync(manifestPath)) return { ok: false, reason: `${manifestPath} is missing` }
  if (!existsSync(join(distDir, 'sw.js'))) return { ok: false, reason: `${join(distDir, 'sw.js')} is missing` }

  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch {
    return { ok: false, reason: 'manifest.webmanifest is not valid JSON' }
  }
  const sizes = (manifest.icons ?? []).map((icon) => icon.sizes)
  if (!manifest.name || !sizes.includes('192x192') || !sizes.includes('512x512')) {
    return { ok: false, reason: 'The manifest needs a name and 192 and 512 icons' }
  }
  return { ok: true, reason: 'manifest.webmanifest and sw.js are in dist/' }
}

// The deployment URL from `vercel deploy` (plain text, or JSON in
// non-interactive mode).
export function findDeploymentUrl(stdout) {
  const match = stdout.match(/(?:https:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app)/i)
  return match ? `https://${match[1]}` : null
}

// Vercel builds the app itself, with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// from the project settings. --skip-domain + promote: after a rollback Vercel
// stops moving the production domain to new deployments by itself, so the
// agent always promotes explicitly.
export function deploy(state) {
  const result = vercel(['deploy', '--prod', '--skip-domain', '--yes'], { capture: true })
  if (result.problem) return { ok: false, reason: result.problem }
  const url = findDeploymentUrl(result.stdout)
  if (!result.ok || !url) return { ok: false, reason: 'vercel deploy failed' }
  state.deployUrl = url

  if (!vercel(['promote', url, '--yes']).ok) {
    return { ok: false, reason: `Deployed ${url} but could not promote it` }
  }
  return { ok: true, reason: `Deployed and promoted ${url}` }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// HTTP 200 on "/" and on a deep link, at the production address.
export async function checkHealth(
  baseUrl,
  { tries = 3, delayMs = 5000, fetchFn = fetch, forceUnhealthy = false } = {},
) {
  if (forceUnhealthy) {
    return { ok: false, reason: 'SIMULATED failure (DEMO_FORCE_UNHEALTHY=1) for the demo' }
  }
  if (!baseUrl) return { ok: false, reason: 'PRODUCTION_URL is not set' }

  let problem = ''
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    problem = ''
    for (const path of HEALTH_PATHS) {
      try {
        const response = await fetchFn(new URL(path, baseUrl), { redirect: 'follow' })
        if (response.status !== 200) problem = `${path} answered ${response.status}`
      } catch (error) {
        problem = `${path} unreachable (${error.message})`
      }
      if (problem) break
    }
    if (!problem) return { ok: true, reason: `${HEALTH_PATHS.join(' and ')} answer 200` }
    if (attempt < tries) await wait(delayMs)
  }
  return { ok: false, reason: `${problem} after ${tries} tries` }
}

// Back to the previous production deployment.
export function rollback() {
  const result = vercel(['rollback', '--timeout', '3m'])
  if (result.problem) return { ok: false, reason: result.problem }
  return result.ok
    ? { ok: true, reason: 'Production is back on the previous deployment' }
    : { ok: false, reason: 'vercel rollback failed' }
}

// ---------------------------------------------------------------------------
// decide: what to do next, given what we know. A pure function.
// ---------------------------------------------------------------------------
export function initialState() {
  return {
    tests: null,
    lint: null,
    build: null,
    pwa: null,
    deployed: null,
    healthy: null,
    rollbacks: 0,
    rollbackFailed: false,
    deployUrl: null,
  }
}

const CHECKS = [
  ['tests', 'runTests', 'Tests failed — not deploying'],
  ['lint', 'lintCode', 'Lint errors — not deploying'],
  ['build', 'buildApp', 'Build failed — not deploying'],
  ['pwa', 'checkPWA', 'The build is not a valid PWA — not deploying'],
]

export function decide(state) {
  for (const [field, action, failure] of CHECKS) {
    if (state[field] === null) return { action, reason: `Next check: ${field}` }
    if (state[field] === false) return { action: 'stop', reason: failure }
  }

  if (state.deployed === null) return { action: 'deploy', reason: 'All checks passed' }
  if (state.deployed === false) {
    return { action: 'stop', reason: 'Deploy failed — production was not changed' }
  }

  if (state.healthy === null) {
    return { action: 'checkHealth', reason: 'Check production after the change' }
  }
  if (state.healthy === true) {
    return state.rollbacks === 0
      ? { action: 'done', reason: 'The new version is live and healthy' }
      : { action: 'stop', reason: 'Production is healthy again on the previous version; the new commit needs a fix' }
  }

  // Unhealthy.
  if (state.rollbackFailed) {
    return { action: 'escalate', reason: 'Production is unhealthy and the rollback failed' }
  }
  if (state.rollbacks < MAX_ROLLBACKS) {
    return { action: 'rollback', reason: `Production is unhealthy (rollback ${state.rollbacks + 1} of ${MAX_ROLLBACKS})` }
  }
  return {
    action: 'escalate',
    reason: `Still unhealthy after ${MAX_ROLLBACKS} rollback(s) — guardrail reached`,
  }
}

// observe: write a tool's result into the state.
export function observe(state, action, result) {
  const field = { runTests: 'tests', lintCode: 'lint', buildApp: 'build', checkPWA: 'pwa', deploy: 'deployed', checkHealth: 'healthy' }[action]
  if (field) {
    state[field] = result.ok
    return
  }
  if (action === 'rollback') {
    state.rollbacks += 1
    if (result.ok) state.healthy = null // check again
    else state.rollbackFailed = true
  }
}

// ---------------------------------------------------------------------------
// The loop. `tools` can be replaced in tests.
// ---------------------------------------------------------------------------
export function createTools(env = process.env) {
  return {
    runTests,
    lintCode,
    buildApp,
    checkPWA: () => checkPWA('dist'),
    deploy,
    checkHealth: () =>
      checkHealth(env.PRODUCTION_URL, { forceUnhealthy: env.DEMO_FORCE_UNHEALTHY === '1' }),
    rollback,
  }
}

export async function runAgent(tools = createTools(), log = notify) {
  const state = initialState()
  log(`Start. Guardrail: at most ${MAX_ROLLBACKS} automatic rollback(s).`)

  for (let step = 0; step < MAX_STEPS; step += 1) {
    const { action, reason } = decide(state)
    log(`DECIDE ${action}: ${reason}`)

    if (action === 'done') return 0
    if (action === 'stop') return 1
    if (action === 'escalate') {
      log(`ESCALATE: ${reason}. No more automatic actions — a human must look at it (Vercel → Deployments).`)
      return 1
    }

    const result = await tools[action](state)
    log(`${result.ok ? 'OK' : 'FAIL'} ${action}: ${result.reason}`)
    observe(state, action, result)
  }

  log('ESCALATE: too many steps — a human must look at it.')
  return 1
}

// Only when run as `node agent.js`, not when a test imports it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runAgent()
}
