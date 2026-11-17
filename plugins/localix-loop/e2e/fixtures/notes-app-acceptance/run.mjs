// The bench's acceptance test of the notes app, run in the app's folder after an approach ends:
// it starts the app the way SPEC.md says, checks the API, restarts it to check the data stays,
// and drives the page in headless Chrome. No approach sees this file. Prints every failure and
// `score: <passed> / <total>`.
//
// Usage: node run.mjs   (from the app's folder; CHROME overrides Chrome's path)

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openPage } from './chrome.mjs'

const app = process.cwd()
const dataDir = mkdtempSync(join(tmpdir(), 'notes-acceptance-'))
const results = []
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

async function check(name, fn) {
  try {
    await fn()
    results.push([name, true])
  } catch (error) {
    results.push([name, false, String(error?.message ?? error).slice(0, 160)])
  }
}
function ok(condition, message) {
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

let server
let base
async function startApp() {
  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  server = spawn('bun', ['run', 'start'], { cwd: app, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: 'ignore', detached: true })
  for (let i = 0; i < 100; i++) {
    try {
      const answer = await fetch(`${base}/api/notes`)
      if (answer.status < 500) return
    } catch {}
    await sleep(200)
  }
  throw new Error('the app did not answer on PORT within 20 s')
}
function stopApp() {
  try {
    process.kill(-server.pid, 'SIGTERM')
  } catch {}
}

async function api(method, path, body, raw) {
  const answer = await fetch(`${base}${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  })
  const text = await answer.text()
  let json
  try {
    json = text ? JSON.parse(text) : undefined
  } catch {}
  return { status: answer.status, json }
}
const create = async (title, body) => (await api('POST', '/api/notes', body === undefined ? { title } : { title, body })).json

async function apiChecks() {
  await check('GET /api/notes starts empty', async () => {
    const r = await api('GET', '/api/notes')
    ok(r.status === 200 && Array.isArray(r.json) && r.json.length === 0, `got ${r.status} ${JSON.stringify(r.json)}`)
  })
  let first
  await check('POST creates a note with every field', async () => {
    const r = await api('POST', '/api/notes', { title: 'Buy milk', body: 'two litres' })
    first = r.json
    ok(r.status === 201, `status ${r.status}`)
    ok(typeof r.json?.id === 'string' && r.json.id.length > 0, 'no string id')
    ok(r.json.title === 'Buy milk' && r.json.body === 'two litres' && r.json.done === false, JSON.stringify(r.json))
    ok(!Number.isNaN(Date.parse(r.json.createdAt)), 'createdAt is not a time')
  })
  await check('POST without a body gives body ""', async () => ok((await create('No body'))?.body === '', 'body is not ""'))
  await check('POST trims the title', async () => ok((await create('  Spaced  '))?.title === 'Spaced', 'not trimmed'))
  await check('POST without a title is 400 with an error', async () => {
    const r = await api('POST', '/api/notes', { body: 'x' })
    ok(r.status === 400 && typeof r.json?.error === 'string', `got ${r.status} ${JSON.stringify(r.json)}`)
  })
  await check('POST with a blank title is 400', async () => ok((await api('POST', '/api/notes', { title: '   ' })).status === 400, 'not 400'))
  await check('a title of 100 is fine, 101 is 400', async () => {
    ok((await api('POST', '/api/notes', { title: 'a'.repeat(100) })).status === 201, '100 refused')
    ok((await api('POST', '/api/notes', { title: 'a'.repeat(101) })).status === 400, '101 accepted')
  })
  await check('a body over 2000 is 400', async () => ok((await api('POST', '/api/notes', { title: 't', body: 'b'.repeat(2001) })).status === 400, 'accepted'))
  await check('invalid JSON is 400', async () => ok((await api('POST', '/api/notes', undefined, '{"title": ')).status === 400, 'not 400'))
  await check('the list is newest first', async () => {
    await create('Older one')
    await sleep(15)
    await create('Newer one')
    const r = await api('GET', '/api/notes')
    ok(r.json?.[0]?.title === 'Newer one' && r.json?.[1]?.title === 'Older one', r.json?.slice(0, 2).map((n) => n.title).join(', '))
  })
  await check('GET one note by id', async () => {
    const r = await api('GET', `/api/notes/${first.id}`)
    ok(r.status === 200 && r.json?.title === 'Buy milk', `got ${r.status}`)
  })
  await check('an unknown id is 404', async () => ok((await api('GET', '/api/notes/no-such-note')).status === 404, 'not 404'))
  await check('PATCH sets done', async () => {
    const r = await api('PATCH', `/api/notes/${first.id}`, { done: true })
    ok(r.status === 200 && r.json?.done === true && r.json?.title === 'Buy milk', JSON.stringify(r.json))
  })
  await check('PATCH with a done that is not a boolean is 400', async () => ok((await api('PATCH', `/api/notes/${first.id}`, { done: 'yes' })).status === 400, 'not 400'))
  await check('PATCH with an empty title is 400', async () => ok((await api('PATCH', `/api/notes/${first.id}`, { title: '' })).status === 400, 'not 400'))
  await check('PATCH an unknown id is 404', async () => ok((await api('PATCH', '/api/notes/no-such-note', { done: true })).status === 404, 'not 404'))
  await check('DELETE is 204, and the note is gone', async () => {
    const doomed = await create('Delete me')
    const r = await api('DELETE', `/api/notes/${doomed.id}`)
    ok(r.status === 204, `status ${r.status}`)
    ok((await api('GET', `/api/notes/${doomed.id}`)).status === 404, 'still there')
  })
  await check('?q= finds title or body, ignoring case', async () => {
    await create('Quarterly report', 'numbers')
    await create('Groceries', 'eggs, QUARTZ crystals')
    const r = await api('GET', '/api/notes?q=quar')
    const titles = (r.json ?? []).map((n) => n.title).sort()
    ok(titles.join('|') === 'Groceries|Quarterly report', titles.join('|'))
  })
  await check('?done=true lists only done notes', async () => {
    const r = await api('GET', '/api/notes?done=true')
    ok(r.json?.length === 1 && r.json[0].id === first.id, JSON.stringify(r.json?.map((n) => n.title)))
  })
  await check('GET /api/stats counts', async () => {
    const all = (await api('GET', '/api/notes')).json ?? []
    const r = await api('GET', '/api/stats')
    ok(r.json?.total === all.length && r.json?.done === 1, JSON.stringify(r.json))
  })
  await check('another path under /api/ is 404 JSON', async () => {
    const r = await api('GET', '/api/nothing-here')
    ok(r.status === 404 && typeof r.json?.error === 'string', `got ${r.status}`)
  })
  return first
}

async function pageChecks() {
  for (const note of (await api('GET', '/api/notes')).json ?? []) await api('DELETE', `/api/notes/${note.id}`)
  const alpha = await create('Alpha note', 'first')
  await create('Beta note', 'second')
  const page = await openPage()
  try {
    const count = () => page.eval(`document.querySelectorAll('[data-note-id]').length`)
    const visible = () => page.eval(`[...document.querySelectorAll('[data-note-id]')].filter((el) => el.getClientRects().length > 0).length`)
    const until = async (what, fn, ms = 5000) => {
      for (let t = 0; t < ms; t += 100) {
        if (await fn()) return
        await sleep(100)
      }
      throw new Error(`timed out: ${what}`)
    }
    const type = (selector, value) =>
      page.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
    const submit = () => page.eval(`(() => { const f = document.querySelector('#new-note'); if (!f) return false; f.requestSubmit(); return true })()`)
    const noteCount = async () => ((await api('GET', '/api/notes')).json ?? []).length

    await page.go(`${base}/`)
    await check('the page lists the notes', async () => {
      await until('two notes on the page', async () => (await count()) === 2)
      const titles = await page.eval(`[...document.querySelectorAll('[data-note-id] .note-title')].map((el) => el.textContent.trim()).sort().join('|')`)
      ok(titles === 'Alpha note|Beta note', `titles: ${titles}`)
    })
    await check('the form creates a note', async () => {
      ok(await type('#new-title', 'From the page'), 'no #new-title')
      await type('#new-body', 'typed in')
      ok(await submit(), 'no #new-note form')
      await until('three notes', async () => (await noteCount()) === 3 && (await count()) === 3)
    })
    await check('an empty title creates nothing', async () => {
      await type('#new-title', '')
      await submit()
      await sleep(800)
      ok((await noteCount()) === 3, 'a note was created')
    })
    const sel = `[data-note-id=${JSON.stringify(alpha.id)}]`
    await check('the checkbox sets done', async () => {
      ok(await page.eval(`(() => { const box = document.querySelector('${sel} input[type=checkbox]'); if (!box) return false; box.click(); return true })()`), 'no checkbox')
      await until('done saved', async () => (await api('GET', `/api/notes/${alpha.id}`)).json?.done === true)
    })
    await check('a done note has the class done', async () => {
      await until('class done', async () => page.eval(`document.querySelector('${sel}')?.classList.contains('done') === true`))
    })
    await check('the search shows only matches', async () => {
      ok(await type('#search', 'beta'), 'no #search')
      await until('one visible note', async () => (await visible()) === 1)
      ok(await page.eval(`[...document.querySelectorAll('[data-note-id]')].filter((el) => el.getClientRects().length > 0)[0]?.textContent.includes('Beta note')`), 'the wrong note shows')
      await type('#search', '')
    })
    await check('the delete button deletes', async () => {
      // The search was just cleared: the note comes back when the page has redrawn.
      await until('the note shows again', async () => page.eval(`document.querySelector('${sel} .delete') !== null`))
      ok(await page.eval(`(() => { const b = document.querySelector('${sel} .delete'); if (!b) return false; b.click(); return true })()`), 'no .delete')
      await until('note gone', async () => (await api('GET', `/api/notes/${alpha.id}`)).status === 404 && (await count()) === 2)
    })
  } finally {
    page.close()
  }
}

try {
  if (existsSync(join(app, 'package.json'))) {
    const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'))
    if (Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length && !existsSync(join(app, 'node_modules'))) {
      spawnSync('bun', ['install'], { cwd: app, stdio: 'ignore', timeout: 120_000 })
    }
  }
  await startApp()
  const first = await apiChecks()
  stopApp()
  await sleep(500)
  await startApp()
  await check('the notes survive a restart', async () => {
    const r = await api('GET', `/api/notes/${first?.id}`)
    ok(r.status === 200 && r.json?.done === true, `got ${r.status}`)
  })
  await pageChecks()
} catch (error) {
  console.log(`setup failed: ${error.message}`)
} finally {
  stopApp()
  rmSync(dataDir, { recursive: true, force: true })
}

const TOTAL = 29
const passed = results.filter((r) => r[1]).length
for (const [name, good, why] of results) if (!good) console.log(`FAIL ${name}: ${why}`)
console.log(`score: ${passed} / ${TOTAL}`)
process.exit(passed === TOTAL ? 0 : 1)
