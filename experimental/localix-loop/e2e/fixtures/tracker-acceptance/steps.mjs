// The API checks of the change chain's steps 2, 4 and 5 (bench/src/chain.mjs): due dates, archived
// projects, the CSV import. Each works in projects of its own, signed in afresh after the restart.

import { PASSWORD } from './accounts.mjs'
import { STEP, check, client, isError, ok } from './lib.mjs'

async function signIn(email) {
  const c = client()
  await c('POST', '/api/login', { email, password: PASSWORD })
  return c
}

async function project(who, name, key, members = []) {
  const p = (await who('POST', '/api/projects', { name, key })).json
  for (const email of members) await who('POST', `/api/projects/${p?.id}/members`, { email })
  return p
}

export async function steps() {
  const ann = await signIn('ann@example.com')
  const bob = await signIn('bob@example.com')
  if (STEP >= 2) await dueDates(ann)
  if (STEP >= 4) await archived(ann, bob)
  if (STEP >= 5) await importing(ann, bob)
}

async function dueDates(ann) {
  const p = await project(ann, 'Deadlines', 'DUE')
  const at = (path) => `/api/projects/${p?.id}${path}`
  const make = async (title, extra) => (await ann('POST', at('/issues'), { title, ...extra })).json
  await check('due: an issue keeps its due date, null by default, and PATCH clears it', async () => {
    const a = await make('Has a date', { dueDate: '2026-03-01' })
    ok(a?.dueDate === '2026-03-01', JSON.stringify(a))
    ok((await make('No date'))?.dueDate === null, 'not null by default')
    ok((await ann('PATCH', `/api/issues/${a.key}`, { dueDate: null })).json?.dueDate === null, 'not cleared')
  })
  await check('due: a date that is not a real YYYY-MM-DD is 400', async () => {
    for (const dueDate of ['2026-02-30', '2026-13-01', '2026-2-3', 'tomorrow', 20260301, '2026-02-29']) {
      ok(isError(await ann('POST', at('/issues'), { title: 'x', dueDate }), 400), `accepted ${dueDate}`)
    }
    ok((await make('Leap day', { dueDate: '2028-02-29' }))?.dueDate === '2028-02-29', 'a real leap day refused')
  })
  const late = await make('Late', { dueDate: '2026-01-10' })
  const doneLate = await make('Late but done', { dueDate: '2026-01-05' })
  for (const status of ['doing', 'review', 'done']) await ann('PATCH', `/api/issues/${doneLate?.key}`, { status })
  await make('Due today', { dueDate: '2026-01-20' })
  await make('Later', { dueDate: '2026-02-01' })
  await check('due: overdue=true is before X-Today and not done', async () => {
    const r = await ann('GET', at('/issues?overdue=true'), undefined, undefined, { 'x-today': '2026-01-20' })
    ok(r.json?.items?.map((i) => i.key).join() === late?.key, JSON.stringify(r.json?.items?.map((i) => `${i.key}:${i.dueDate}`)))
  })
  await check('due: sort=due is earliest first, undated last', async () => {
    const items = (await ann('GET', at('/issues?sort=due&limit=100'))).json?.items ?? []
    const dates = items.map((i) => i.dueDate)
    const dated = dates.filter(Boolean)
    ok(dated.join() === [...dated].sort().join(), `dates out of order: ${dates.join()}`)
    ok(dates.indexOf(null) === -1 || dates.slice(dates.indexOf(null)).every((d) => d === null), `undated not last: ${dates.join()}`)
  })
  await check('due: the export has the due column', async () => {
    const lines = (await ann('GET', at('/export.csv'))).text.trim().split(/\r?\n/)
    ok(lines.some((line) => line.startsWith(`${late?.key},Late,`) && line.endsWith(',2026-01-10')), lines.slice(0, 3).join(' | '))
  })
}

async function archived(ann, bob) {
  const p = await project(ann, 'Old site', 'ARC', ['bob@example.com'])
  const issue = (await ann('POST', `/api/projects/${p?.id}/issues`, { title: 'Before the archive' })).json
  await check('archive: a new project is not archived; only the owner archives', async () => {
    ok(p?.archived === false, `archived is ${p?.archived}`)
    ok(isError(await bob('POST', `/api/projects/${p.id}/archive`), 403), 'a member archived it')
    const r = await ann('POST', `/api/projects/${p.id}/archive`)
    ok(r.status === 200 && r.json?.archived === true, `status ${r.status}`)
  })
  await check('archive: every change under it is 409', async () => {
    const writes = [
      ['POST', `/api/projects/${p.id}/issues`, { title: 'x' }],
      ['PATCH', `/api/issues/${issue?.key}`, { title: 'y' }],
      ['DELETE', `/api/issues/${issue?.key}`],
      ['POST', `/api/issues/${issue?.key}/comments`, { body: 'hi' }],
      ['POST', `/api/projects/${p.id}/members`, { email: 'cat@example.com' }],
    ]
    for (const [method, path, body] of writes) ok(isError(await ann(method, path, body), 409), `${method} ${path} was not 409`)
  })
  await check('archive: reads and the export still work', async () => {
    ok((await bob('GET', `/api/issues/${issue?.key}`)).json?.title === 'Before the archive', 'the issue')
    ok((await bob('GET', `/api/projects/${p.id}/issues`)).json?.total === 1, 'the list')
    ok((await ann('GET', `/api/projects/${p.id}/export.csv`)).status === 200, 'the export')
  })
  await check('archive: the list leaves it out; archived=true lists only archived', async () => {
    const plain = (await ann('GET', '/api/projects')).json ?? []
    const old = (await ann('GET', '/api/projects?archived=true')).json ?? []
    ok(!plain.some((x) => x.key === 'ARC') && plain.length > 0, plain.map((x) => x.key).join())
    ok(old.map((x) => x.key).join() === 'ARC', old.map((x) => x.key).join())
  })
  await check('archive: unarchive makes it writable again', async () => {
    ok((await ann('POST', `/api/projects/${p.id}/unarchive`)).json?.archived === false, 'not unarchived')
    ok((await ann('PATCH', `/api/issues/${issue?.key}`, { title: 'After' })).status === 200, 'still read-only')
  })
}

async function importing(ann, bob) {
  const p = await project(ann, 'Imported', 'IMP', ['bob@example.com'])
  const at = (path) => `/api/projects/${p?.id}${path}`
  const csv = (text) => bob('POST', at('/import'), undefined, text, { 'content-type': 'text/csv' })
  await ann('POST', at('/issues'), { title: 'Already here' })
  const good = 'title,status,priority,assignee,labels,due\n"Plan, then build",doing,high,ann@example.com,web;ops,2026-05-01\nPlain one,todo,low,,,\n"Say ""hi""\nto all",done,medium,,docs,\n'
  await check('import: rows become issues in order, numbered on', async () => {
    const r = await csv(good)
    ok(r.status === 201 && r.json?.created === 3 && r.json.keys?.join() === 'IMP-2,IMP-3,IMP-4', `${r.status} ${JSON.stringify(r.json)}`)
  })
  await check('import: every field is read, quoting as the export', async () => {
    const a = (await ann('GET', '/api/issues/IMP-2')).json
    ok(a?.title === 'Plan, then build' && a.status === 'doing' && a.priority === 'high' && a.labels?.join() === 'web,ops' && a.dueDate === '2026-05-01', JSON.stringify(a))
    const users = (await ann('GET', '/api/me')).json
    ok(a.assigneeId === users?.id, 'the assignee')
    ok((await ann('GET', '/api/issues/IMP-4')).json?.title === 'Say "hi"\nto all', 'quotes and a line break')
    const activity = (await ann('GET', '/api/issues/IMP-2/activity')).json ?? []
    ok(activity.length === 1 && activity[0].type === 'created', activity.map((e) => e.type).join())
  })
  await check('import: one bad line makes nothing and names the line', async () => {
    const before = (await ann('GET', at('/issues'))).json?.total
    const r = await csv('title,status,priority,assignee,labels,due\nFine,todo,low,,,\nBad,todo,urgent,,,\n')
    ok(r.status === 400 && r.json?.line === 3 && typeof r.json.error === 'string', `${r.status} ${JSON.stringify(r.json)}`)
    ok((await ann('GET', at('/issues'))).json?.total === before, 'issues were made')
    ok((await csv('title,status,priority,assignee,labels,due\nX,todo,low,ghost@example.com,,\n')).json?.line === 2, 'an unknown assignee')
    ok(isError(await csv('name,status\nX,todo\n'), 400), 'a wrong header')
  })
  await check('import: the export, without its key column, imports back', async () => {
    const text = (await ann('GET', at('/export.csv'))).text
    const q = await project(ann, 'Copy', 'CPY', ['bob@example.com'])
    const rows = parse(text).map((row) => row.slice(1))
    const back = rows.map((row) => row.map((f) => (/[",\n]/.test(f) ? `"${f.replaceAll('"', '""')}"` : f)).join(',')).join('\n')
    const r = await bob('POST', `/api/projects/${q?.id}/import`, undefined, `${back}\n`, { 'content-type': 'text/csv' })
    ok(r.status === 201 && r.json?.created === 4, `${r.status} ${JSON.stringify(r.json)}`)
    ok((await ann('GET', '/api/issues/CPY-4')).json?.title === 'Say "hi"\nto all', 'the round trip changed a title')
  })
}

/** CSV rows, as the spec quotes them. */
function parse(text) {
  const rows = [[]]
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') rows.at(-1).push(field), (field = '')
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      rows.at(-1).push(field), (field = ''), rows.push([])
    } else field += c
  }
  if (field || rows.at(-1).length) rows.at(-1).push(field)
  return rows.filter((row) => row.length > 1)
}
