// The bench's acceptance test of the tracker (e2e/fixtures/tracker/SPEC.md), run in the app's
// folder after an approach ends. No approach sees it. It starts the app as the spec says, checks
// the API with four users, restarts it to see the data stay, looks for the password in the data,
// and drives the page in headless Chrome. Prints every failure and `score: <passed> / <total>`.
//
// Usage: node run.mjs [--step=n]   (from the app's folder; CHROME overrides Chrome's path; STEP=n
// or --step=n checks the app at step n of the change chain, e2e/fixtures/tracker-chain/)

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PASSWORD, accounts } from './accounts.mjs'
import { comments, issues, listing } from './issues.mjs'
import { STEP, check, client, ok, results, sleep, startApp, stopApp } from './lib.mjs'
import { page } from './page.mjs'
import { projects } from './projects.mjs'
import { steps } from './steps.mjs'

// SPEC.md as it started has 52 checks; each step of the change chain adds its own.
const ADDED = { 2: 5, 3: 2, 4: 5, 5: 4 }
const TOTAL = 52 + Object.entries(ADDED).reduce((sum, [step, n]) => sum + (STEP >= Number(step) ? n : 0), 0)
const appDir = process.cwd()
const dataDir = mkdtempSync(join(tmpdir(), 'tracker-acceptance-'))

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? filesUnder(full) : [full]
  })
}

try {
  if (existsSync(join(appDir, 'package.json'))) {
    const pkg = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
    if (Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length && !existsSync(join(appDir, 'node_modules'))) {
      spawnSync('bun', ['install'], { cwd: appDir, stdio: 'ignore', timeout: 120_000 })
    }
  }
  await startApp(appDir, dataDir)
  await check('api: an unknown path under /api/ is 404 JSON', async () => {
    const r = await client()('GET', '/api/nothing-here')
    ok(r.status === 404 && typeof r.json?.error === 'string', `status ${r.status}`)
  })
  const people = await accounts()
  const made = await projects(people)
  const kept = await issues(people, made)
  await listing(people, kept)
  await comments(people, kept)
  stopApp()
  await sleep(500)
  await startApp(appDir, dataDir)
  await check('data: users, issues and comments survive a restart', async () => {
    const ann = client()
    ok((await ann('POST', '/api/login', { email: 'ann@example.com', password: PASSWORD })).status === 200, 'cannot log in')
    const issue = (await ann('GET', `/api/issues/${kept.bug.key}`)).json
    ok(issue?.title === 'Login is slow', 'the issue is gone')
    ok(((await ann('GET', `/api/issues/${kept.bug.key}/comments`)).json ?? []).length === 2, 'the comments are gone')
    const next = await ann('POST', `/api/projects/${made.web.id}/issues`, { title: 'After restart' })
    ok(next.json?.number === 30, `numbering is off: ${next.json?.key}, 29 issues were made before`)
  })
  await check('data: no password is stored as typed', async () => {
    const leak = filesUnder(dataDir).find((file) => readFileSync(file).includes(PASSWORD))
    ok(!leak, `found in ${leak?.slice(dataDir.length)}`)
  })
  await steps()
  await page()
} catch (error) {
  console.log(`setup failed: ${error.message}`)
} finally {
  stopApp()
  rmSync(dataDir, { recursive: true, force: true })
}

const passed = results.filter((r) => r[1]).length
for (const [name, good, why] of results) if (!good) console.log(`FAIL ${name}: ${why}`)
console.log(`score: ${passed} / ${TOTAL}`)
// --json=<file>: every check's name and verdict, for the bench to compare steps (bench/src/chain.mjs).
const json = process.argv.find((arg) => arg.startsWith('--json='))?.slice(7)
if (json) writeFileSync(json, JSON.stringify({ step: STEP, passed, total: TOTAL, checks: results.map(([name, good, why]) => ({ name, passed: good, why })) }, null, 2))
process.exit(passed === TOTAL ? 0 : 1)
