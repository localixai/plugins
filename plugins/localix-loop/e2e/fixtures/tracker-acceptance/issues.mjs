// Issues: numbering, validation, the status machine, the list's filters, sorting and pages,
// permissions, comments, activity, stats and the CSV export.

import { STEP, check, isError, ok, sleep } from './lib.mjs'

// The status path the tests walk, there and back: from step 1 on, review sits between doing and done.
const PATH = STEP >= 1 ? ['todo', 'doing', 'review', 'done'] : ['todo', 'doing', 'done']

export async function issues({ ann, bob, cat, users }, { web }) {
  const at = (path) => `/api/projects/${web.id}${path}`
  const make = async (who, body) => (await who('POST', at('/issues'), body)).json
  let first
  await check('issues: the first is WEB-1 with every default', async () => {
    const r = await ann('POST', at('/issues'), { title: '  Fix the header  ' })
    first = r.json
    ok(r.status === 201, `status ${r.status}`)
    ok(first?.key === 'WEB-1' && first.number === 1 && first.title === 'Fix the header', JSON.stringify(first))
    ok(first.status === 'todo' && first.priority === 'medium' && first.description === '' && Array.isArray(first.labels) && first.labels.length === 0, 'defaults')
    ok(first.assigneeId === null && first.reporterId === users.ann.id && first.projectId === web.id, 'ids')
    ok(!Number.isNaN(Date.parse(first.createdAt)) && !Number.isNaN(Date.parse(first.updatedAt)), 'times')
  })
  await check('issues: numbers go on and are never reused', async () => {
    const two = await make(ann, { title: 'Two' })
    await ann('DELETE', `/api/issues/${two?.key}`)
    const three = await make(ann, { title: 'Three' })
    ok(two?.key === 'WEB-2' && three?.key === 'WEB-3', `${two?.key} ${three?.key}`)
  })
  await check('issues: bad fields are 400', async () => {
    const bad = [{ title: '' }, { title: 't'.repeat(121) }, { title: 'x', priority: 'urgent' }, { title: 'x', labels: 'bug' }, { title: 'x', labels: ['a', 'a'] }, { title: 'x', labels: [''] }, { title: 'x', description: 'd'.repeat(5001) }, { title: 'x', assigneeId: users.cat.id }]
    for (const body of bad) ok(isError(await ann('POST', at('/issues'), body), 400), JSON.stringify(body).slice(0, 60))
  })
  let bug
  await check('issues: priority, labels and a member assignee are kept', async () => {
    bug = await make(ann, { title: 'Login is slow', description: 'Takes 5 s on mobile', priority: 'high', labels: ['bug', 'auth'], assigneeId: users.bob.id })
    ok(bug?.priority === 'high' && bug.labels.join() === 'bug,auth' && bug.assigneeId === users.bob.id, JSON.stringify(bug))
  })
  await check('issues: GET by key', async () => {
    const r = await bob('GET', `/api/issues/${bug.key}`)
    ok(r.status === 200 && r.json?.title === 'Login is slow', `status ${r.status}`)
    ok(isError(await ann('GET', '/api/issues/WEB-999'), 404), 'unknown key')
    ok(isError(await cat('GET', `/api/issues/${bug.key}`), 404), 'a stranger')
  })
  await check(`issues: status moves ${PATH.join(', ')} and back`, async () => {
    for (const status of [...PATH.slice(1), ...PATH.slice(0, -1).reverse()]) {
      ok((await bob('PATCH', `/api/issues/${bug.key}`, { status })).json?.status === status, `to ${status}`)
    }
  })
  await check('issues: a move that skips a step is 409', async () => {
    ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { status: 'done' }), 409), 'todo to done')
    if (STEP >= 1) {
      ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { status: 'review' }), 409), 'todo to review')
      await ann('PATCH', `/api/issues/${first.key}`, { status: 'doing' })
      ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { status: 'done' }), 409), 'doing to done')
      await ann('PATCH', `/api/issues/${first.key}`, { status: 'todo' })
    }
    ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { status: 'closed' }), 400), 'an unknown status is 400')
  })
  await check('issues: PATCH changes fields and updatedAt', async () => {
    await sleep(15)
    const r = await ann('PATCH', `/api/issues/${first.key}`, { title: 'Fix the site header', priority: 'low', labels: ['ui'] })
    ok(r.status === 200 && r.json?.title === 'Fix the site header' && r.json.priority === 'low' && r.json.labels.join() === 'ui', JSON.stringify(r.json))
    ok(Date.parse(r.json.updatedAt) > Date.parse(first.updatedAt), 'updatedAt did not change')
    ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { title: '' }), 400), 'empty title')
    ok(isError(await ann('PATCH', `/api/issues/${first.key}`, { assigneeId: users.cat.id }), 400), 'a stranger as assignee')
  })
  await check('issues: only the reporter or the owner deletes', async () => {
    const mine = await make(ann, { title: 'Owner made' })
    ok(isError(await bob('DELETE', `/api/issues/${mine?.key}`), 403), 'a member deleted it')
    const his = await make(bob, { title: 'Bob made' })
    ok((await bob('DELETE', `/api/issues/${his?.key}`)).status === 204, 'the reporter could not')
    ok((await ann('DELETE', `/api/issues/${mine?.key}`)).status === 204, 'the owner could not')
    ok(isError(await ann('GET', `/api/issues/${mine?.key}`), 404), 'still there')
  })
  return { first, bug, at, make }
}

export async function listing({ ann, bob, users }, { at, make }) {
  for (let i = 1; i <= 6; i++) {
    await make(ann, { title: `Batch item ${i}`, priority: i % 3 === 0 ? 'high' : 'low', labels: i % 2 ? ['batch'] : [], assigneeId: i <= 2 ? users.bob.id : null })
    await new Promise((done) => setTimeout(done, 5))
  }
  const list = async (who, query) => (await who('GET', at(`/issues${query}`))).json
  await check('list: newest first, with a total', async () => {
    const r = await list(ann, '')
    ok(Array.isArray(r?.items) && typeof r.total === 'number' && r.items.length === r.total, JSON.stringify(r)?.slice(0, 80))
    ok(r.items[0].title === 'Batch item 6' && r.items.at(-1).key === 'WEB-1', `${r.items[0]?.title} … ${r.items.at(-1)?.key}`)
  })
  await check('list: sort=created is oldest first', async () => ok((await list(ann, '?sort=created'))?.items?.[0]?.key === 'WEB-1', 'not oldest first'))
  await check('list: sort=priority is high, medium, low, newest first in each', async () => {
    const items = (await list(ann, '?sort=priority&limit=100'))?.items ?? []
    const rank = { high: 0, medium: 1, low: 2 }
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1], items[i]]
      ok(rank[a.priority] < rank[b.priority] || (rank[a.priority] === rank[b.priority] && Date.parse(a.createdAt) >= Date.parse(b.createdAt)), `${a.key} before ${b.key}`)
    }
    ok(items[0].priority === 'high', 'high is not first')
  })
  await check('list: limit and offset page through, total counts all', async () => {
    const page = await list(ann, '?sort=created&limit=3&offset=2')
    const all = await list(ann, '?sort=created&limit=100')
    ok(page?.items?.length === 3 && page.total === all.total, `${page?.items?.length} ${page?.total}`)
    ok(page.items.map((i) => i.key).join() === all.items.slice(2, 5).map((i) => i.key).join(), 'the wrong page')
  })
  await check('list: the default page is 20, at most 100', async () => {
    for (let i = 0; i < 16; i++) await make(ann, { title: `Filler ${i}` })
    ok((await list(ann, ''))?.items?.length === 20, 'not 20')
    const big = await list(ann, '?limit=500')
    ok(big?.items?.length === Math.min(big.total, 100), `limit=500 gave ${big?.items?.length} of ${big?.total}`)
  })
  await check('list: status, label and assignee filters', async () => {
    ok((await list(ann, '?label=batch&limit=100'))?.items?.every((i) => i.labels.includes('batch')) && (await list(ann, '?label=batch'))?.total === 3, 'label')
    ok((await list(ann, '?status=todo&limit=100'))?.items?.every((i) => i.status === 'todo'), 'status')
    const bobs = await list(bob, '?assignee=me&limit=100')
    ok(bobs?.total === 3 && bobs.items.every((i) => i.assigneeId === users.bob.id), `assignee=me ${bobs?.total}`)
    ok((await list(ann, `?assignee=${users.bob.id}`))?.total === 3, 'assignee by id')
  })
  await check('list: q finds title or description, ignoring case, combined with filters', async () => {
    ok((await list(ann, '?q=MOBILE'))?.items?.[0]?.title === 'Login is slow', 'description')
    ok((await list(ann, '?q=batch item&label=batch'))?.total === 3, 'combined')
  })
}

export async function comments({ ann, bob, cat, users }, { bug, at }) {
  await check('comments: add and list oldest first', async () => {
    const r = await ann('POST', `/api/issues/${bug.key}/comments`, { body: '  Seen on iOS too  ' })
    ok(r.status === 201 && r.json?.body === 'Seen on iOS too' && r.json.authorId === users.ann.id && r.json.issueId === bug.id, JSON.stringify(r.json))
    await new Promise((done) => setTimeout(done, 5))
    await bob('POST', `/api/issues/${bug.key}/comments`, { body: 'Fix is in review' })
    const list = (await bob('GET', `/api/issues/${bug.key}/comments`)).json ?? []
    ok(list.map((c) => c.body).join('|') === 'Seen on iOS too|Fix is in review', list.map((c) => c.body).join('|'))
  })
  await check('comments: an empty body is 400, a stranger 404', async () => {
    ok(isError(await ann('POST', `/api/issues/${bug.key}/comments`, { body: '   ' }), 400), 'empty')
    ok(isError(await cat('POST', `/api/issues/${bug.key}/comments`, { body: 'hi' }), 404), 'stranger')
  })
  await check('activity: created, status, assigned and commented, oldest first', async () => {
    await ann('PATCH', `/api/issues/${bug.key}`, { assigneeId: null })
    const list = (await ann('GET', `/api/issues/${bug.key}/activity`)).json ?? []
    const types = list.map((e) => e.type)
    ok(types[0] === 'created', `first is ${types[0]}`)
    const moves = list.filter((e) => e.type === 'status').map((e) => `${e.from}>${e.to}`)
    const walk = [...PATH.slice(1), ...PATH.slice(0, -1).reverse()]
    const expected = walk.map((to, i) => `${i === 0 ? 'todo' : walk[i - 1]}>${to}`).join()
    ok(moves.join() === expected, `${moves.join()} instead of ${expected}`)
    ok(list.some((e) => e.type === 'assigned' && e.to === null) && types.filter((t) => t === 'commented').length === 2, types.join())
    ok(list.every((e) => typeof e.userId === 'string' && !Number.isNaN(Date.parse(e.at))), 'userId or at missing')
  })
  await check('stats: counts by status and priority', async () => {
    const issues = ((await ann('GET', at('/issues?limit=100'))).json?.items) ?? []
    const r = (await ann('GET', at('/stats'))).json
    const count = (f) => issues.filter(f).length
    ok(PATH.every((status) => r?.[status] === count((i) => i.status === status)), JSON.stringify(r))
    ok(r.byPriority?.high === count((i) => i.priority === 'high') && r.byPriority.low === count((i) => i.priority === 'low'), JSON.stringify(r?.byPriority))
  })
  await check('export: CSV with a header, in number order, quoted where needed', async () => {
    await ann('POST', at('/issues'), { title: 'Quote "this", please', labels: ['a', 'b'], assigneeId: users.bob.id })
    const r = await ann('GET', at('/export.csv'))
    ok(r.status === 200 && r.type.includes('text/csv'), `status ${r.status} ${r.type}`)
    const lines = r.text.trim().split(/\r?\n/)
    ok(lines[0] === `key,title,status,priority,assignee,labels${STEP >= 2 ? ',due' : ''}`, lines[0])
    ok(lines[1].startsWith('WEB-1,Fix the site header,todo,low,,ui'), lines[1])
    ok(lines.at(-1).includes('"Quote ""this"", please"') && lines.at(-1).includes('bob@example.com') && lines.at(-1).endsWith(STEP >= 2 ? 'a;b,' : 'a;b'), lines.at(-1))
  })
}
