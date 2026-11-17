// What every part of the tracker's acceptance test shares: the app's process, a client with its
// own cookie jar (one per user), and the list of results.

import { spawn } from 'node:child_process'
import { createServer } from 'node:net'

// The step of the change chain the app should be at (bench/src/chain.mjs): 0 is SPEC.md as it
// started, n is e2e/fixtures/tracker-chain/spec-<n>.md. `STEP=n` or `--step=n`.
export const STEP = Number(process.env.STEP ?? process.argv.find((arg) => arg.startsWith('--step='))?.slice(7) ?? 0)

export const results = []
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

// What to stop if the run is cut short (the bench's timeout sends SIGTERM): the app and Chrome
// would otherwise outlive it.
const cleanups = new Set()
export const onAbort = (fn) => (cleanups.add(fn), () => cleanups.delete(fn))
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    for (const fn of cleanups) try { fn() } catch {}
    process.exit(143)
  })
}

// One request to the app may take this long; an app that hangs fails the check instead of the run.
const REQUEST_MS = 15_000

export async function check(name, fn) {
  try {
    await fn()
    results.push([name, true])
  } catch (error) {
    results.push([name, false, String(error?.message ?? error).slice(0, 180)])
  }
}

export function ok(condition, message) {
  if (!condition) throw new Error(message)
}

function freePort() {
  return new Promise((done) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })
}

export const app = { base: '', process: undefined }

export async function startApp(cwd, dataDir) {
  const port = await freePort()
  app.base = `http://127.0.0.1:${port}`
  app.process = spawn('bun', ['run', 'start'], { cwd, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: 'ignore', detached: true })
  app.forget?.()
  app.forget = onAbort(stopApp)
  for (let i = 0; i < 100; i++) {
    try {
      const answer = await fetch(`${app.base}/api/me`, { signal: AbortSignal.timeout(2000) })
      if (answer.status < 500) return
    } catch {}
    await sleep(200)
  }
  throw new Error('the app did not answer on PORT within 20 s')
}

export function stopApp() {
  try {
    process.kill(-app.process.pid, 'SIGTERM')
  } catch {}
}

/** A client: one user's cookies. `raw` sends a body as it is. */
export function client() {
  const jar = new Map()
  return async function call(method, path, body, raw, extra = {}) {
    const headers = {}
    if (body !== undefined || raw !== undefined) headers['content-type'] = 'application/json'
    Object.assign(headers, extra)
    if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
    const answer = await fetch(`${app.base}${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual', signal: AbortSignal.timeout(REQUEST_MS) })
    for (const line of answer.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(';')
      const at = pair.indexOf('=')
      const name = pair.slice(0, at).trim()
      const value = pair.slice(at + 1).trim()
      if (value === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(line)) jar.delete(name)
      else jar.set(name, value)
    }
    const text = await answer.text()
    let json
    try {
      json = text ? JSON.parse(text) : undefined
    } catch {}
    return { status: answer.status, json, text, type: answer.headers.get('content-type') ?? '', setCookie: answer.headers.getSetCookie?.() ?? [] }
  }
}

export const isError = (r, status) => r.status === status && typeof r.json?.error === 'string'
