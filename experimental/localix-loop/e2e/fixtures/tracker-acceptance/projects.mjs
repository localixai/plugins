// Projects: creation and keys, membership, and that a stranger learns nothing.

import { check, isError, ok } from './lib.mjs'

export async function projects({ ann, bob, cat, users }) {
  let web
  await check('projects: create one, owned and joined by its maker', async () => {
    const r = await ann('POST', '/api/projects', { name: 'Website', key: 'WEB' })
    ok(r.status === 201, `status ${r.status}`)
    web = r.json
    ok(typeof web?.id === 'string' && web.key === 'WEB' && web.name === 'Website' && web.ownerId === users.ann.id, JSON.stringify(web))
    ok(Array.isArray(web.members) && web.members.includes(users.ann.id), 'the owner is not a member')
  })
  await check('projects: a bad key or name is 400', async () => {
    for (const key of ['W', 'web', 'TOOLONG', 'W3B']) ok(isError(await ann('POST', '/api/projects', { name: 'X', key }), 400), `key ${key}`)
    ok(isError(await ann('POST', '/api/projects', { name: '', key: 'XY' }), 400), 'empty name')
    ok(isError(await ann('POST', '/api/projects', { name: 'n'.repeat(81), key: 'XY' }), 400), 'long name')
  })
  await check('projects: a key in use is 409', async () => ok(isError(await bob('POST', '/api/projects', { name: 'Other', key: 'WEB' }), 409), 'not 409'))
  await check('projects: the list holds only my projects', async () => {
    await bob('POST', '/api/projects', { name: 'Ops', key: 'OPS' })
    const mine = (await ann('GET', '/api/projects')).json ?? []
    ok(mine.length === 1 && mine[0].key === 'WEB', mine.map((p) => p.key).join(','))
  })
  await check('projects: only the owner adds members', async () => {
    ok(isError(await bob('POST', `/api/projects/${web.id}/members`, { email: 'bob@example.com' }), 404), 'a stranger sees the project')
    const r = await ann('POST', `/api/projects/${web.id}/members`, { email: 'BOB@example.com' })
    ok(r.status === 200 && r.json?.members?.includes(users.bob.id), `status ${r.status}`)
    ok(isError(await bob('POST', `/api/projects/${web.id}/members`, { email: 'cat@example.com' }), 403), 'a member added one')
  })
  await check('projects: adding a member twice changes nothing', async () => {
    const r = await ann('POST', `/api/projects/${web.id}/members`, { email: 'bob@example.com' })
    ok(r.status === 200 && r.json.members.filter((id) => id === users.bob.id).length === 1, JSON.stringify(r.json?.members))
  })
  await check('projects: an email without an account is 404', async () => ok(isError(await ann('POST', `/api/projects/${web.id}/members`, { email: 'ghost@example.com' }), 404), 'not 404'))
  await check('projects: a member sees the project in the list', async () => {
    const list = (await bob('GET', '/api/projects')).json ?? []
    ok(list.some((p) => p.key === 'WEB') && list.some((p) => p.key === 'OPS'), list.map((p) => p.key).join(','))
  })
  await check('projects: a stranger gets 404 for the project and its issues', async () => {
    ok(isError(await cat('GET', `/api/projects/${web.id}/issues`), 404), 'issues')
    ok(isError(await cat('GET', `/api/projects/${web.id}/stats`), 404), 'stats')
    ok(isError(await cat('POST', `/api/projects/${web.id}/issues`, { title: 'x' }), 404), 'create')
  })
  return { web }
}
