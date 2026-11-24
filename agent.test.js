// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkHealth,
  checkPWA,
  decide,
  findDeploymentUrl,
  initialState,
  MAX_ROLLBACKS,
  runAgent,
  vercelArgs,
} from './agent.js'

// Fake tools: each returns the next answer from its list (or ok by default).
// No command or network is touched.
function fakeTools(answers = {}) {
  const calls = []
  const tools = {}
  for (const name of ['runTests', 'lintCode', 'buildApp', 'checkPWA', 'deploy', 'checkHealth', 'rollback']) {
    const queue = [...(answers[name] ?? [])]
    tools[name] = async () => {
      calls.push(name)
      const ok = queue.length ? queue.shift() : true
      return { ok, reason: ok ? `${name} ok` : `${name} failed` }
    }
  }
  return { tools, calls }
}

async function runWith(answers) {
  const { tools, calls } = fakeTools(answers)
  const lines = []
  const exitCode = await runAgent(tools, (line) => lines.push(line))
  return { exitCode, calls, log: lines.join('\n') }
}

describe('decide()', () => {
  it('runs the checks in order before deploying', () => {
    const state = initialState()
    expect(decide(state).action).toBe('runTests')
    Object.assign(state, { tests: true })
    expect(decide(state).action).toBe('lintCode')
    Object.assign(state, { lint: true, build: true, pwa: true })
    expect(decide(state)).toEqual({ action: 'deploy', reason: 'All checks passed' })
  })

  it('stops with the reason when a check fails', () => {
    expect(decide({ ...initialState(), tests: false })).toEqual({
      action: 'stop',
      reason: 'Tests failed — not deploying',
    })
    expect(decide({ ...initialState(), tests: true, lint: true, build: true, pwa: false }).action).toBe('stop')
  })

  it('rolls back once, then escalates', () => {
    const unhealthy = { ...initialState(), tests: true, lint: true, build: true, pwa: true, deployed: true, healthy: false }
    expect(decide(unhealthy).action).toBe('rollback')
    expect(decide({ ...unhealthy, rollbacks: MAX_ROLLBACKS }).action).toBe('escalate')
  })
})

describe('the agent loop', () => {
  it('deploys when everything passes and the site is healthy', async () => {
    const { exitCode, calls } = await runWith({})
    expect(exitCode).toBe(0)
    expect(calls).toEqual(['runTests', 'lintCode', 'buildApp', 'checkPWA', 'deploy', 'checkHealth'])
  })

  it('never deploys when the tests fail', async () => {
    const { exitCode, calls, log } = await runWith({ runTests: [false] })
    expect(exitCode).toBe(1)
    expect(calls).toEqual(['runTests'])
    expect(log).toContain('DECIDE stop: Tests failed — not deploying')
  })

  it('rolls back an unhealthy deploy and reports the job as failed', async () => {
    const { exitCode, calls, log } = await runWith({ checkHealth: [false, true] })
    expect(calls.slice(-3)).toEqual(['checkHealth', 'rollback', 'checkHealth'])
    expect(exitCode).toBe(1)
    expect(log).toContain('healthy again on the previous version')
  })

  it('stops after MAX_ROLLBACKS and asks a human', async () => {
    const { exitCode, calls, log } = await runWith({ checkHealth: [false, false, false] })
    expect(calls.filter((name) => name === 'rollback')).toHaveLength(MAX_ROLLBACKS)
    expect(exitCode).toBe(1)
    expect(log).toMatch(/ESCALATE: .*guardrail reached.*a human must look at it/)
  })

  it('escalates at once when the rollback itself fails', async () => {
    const { calls, log } = await runWith({ checkHealth: [false], rollback: [false] })
    expect(calls.at(-1)).toBe('rollback')
    expect(log).toContain('ESCALATE: Production is unhealthy and the rollback failed')
  })
})

describe('checkPWA()', () => {
  let dir
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  function makeDist(files) {
    dir = mkdtempSync(join(tmpdir(), 'fixit-dist-'))
    mkdirSync(dir, { recursive: true })
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content)
    return dir
  }

  const manifest = JSON.stringify({
    name: 'Campus FixIt',
    icons: [{ sizes: '192x192' }, { sizes: '512x512' }],
  })

  it('passes with a manifest and a service worker', () => {
    expect(checkPWA(makeDist({ 'manifest.webmanifest': manifest, 'sw.js': '' })).ok).toBe(true)
  })

  it('fails without the service worker', () => {
    const result = checkPWA(makeDist({ 'manifest.webmanifest': manifest }))
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('sw.js')
  })

  it('fails with a manifest without icons', () => {
    const result = checkPWA(makeDist({ 'manifest.webmanifest': '{"name":"x"}', 'sw.js': '' }))
    expect(result.ok).toBe(false)
  })
})

describe('checkHealth()', () => {
  it('needs 200 on "/" and on the deep link', async () => {
    const fetchFn = vi.fn(async (url) => ({ status: url.pathname === '/reports' ? 404 : 200 }))
    const result = await checkHealth('https://fixit.example', { tries: 1, fetchFn })
    expect(result).toEqual({ ok: false, reason: '/reports answered 404 after 1 tries' })

    const healthy = await checkHealth('https://fixit.example', { tries: 1, fetchFn: async () => ({ status: 200 }) })
    expect(healthy.ok).toBe(true)
  })

  it('reports the simulated failure for the demo without calling the site', async () => {
    const fetchFn = vi.fn()
    const result = await checkHealth('https://fixit.example', { forceUnhealthy: true, fetchFn })
    expect(result.reason).toContain('SIMULATED')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('vercelArgs()', () => {
  it('adds the team scope and keeps the token out of the arguments', () => {
    const env = { VERCEL_TOKEN: 'secret-token', VERCEL_ORG_ID: 'team_abc' }
    const { args } = vercelArgs(['promote', 'https://x.vercel.app', '--yes'], env)
    expect(args).toEqual(['promote', 'https://x.vercel.app', '--yes', '--scope', 'team_abc'])
    expect(args.join(' ')).not.toContain('secret-token')
  })

  it('reports a missing secret instead of throwing', () => {
    expect(vercelArgs(['deploy'], {})).toEqual({ problem: 'VERCEL_TOKEN is not set' })
    expect(vercelArgs(['deploy'], { VERCEL_TOKEN: 't' })).toEqual({ problem: 'VERCEL_ORG_ID is not set' })
  })
})

describe('findDeploymentUrl()', () => {
  it('reads the URL from plain or JSON output', () => {
    expect(findDeploymentUrl('https://campus-fixit-abc123.vercel.app\n')).toBe('https://campus-fixit-abc123.vercel.app')
    expect(findDeploymentUrl('{"url":"campus-fixit-abc123.vercel.app"}')).toBe('https://campus-fixit-abc123.vercel.app')
    expect(findDeploymentUrl('Error: no token')).toBeNull()
  })
})
