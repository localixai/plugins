// Accounts and sessions: signup, login, logout, me, and the 401 on every other route.

import { check, client, isError, ok } from './lib.mjs'

export const PASSWORD = 'correct horse 9'

export async function accounts() {
  const ann = client()
  const users = {}
  await check('accounts: signup creates the user and signs in', async () => {
    const r = await ann('POST', '/api/signup', { email: 'Ann@Example.com', password: PASSWORD, name: '  Ann  ' })
    ok(r.status === 201, `status ${r.status}`)
    ok(typeof r.json?.id === 'string' && r.json.email === 'ann@example.com' && r.json.name === 'Ann', JSON.stringify(r.json))
    ok(!('password' in r.json) && !JSON.stringify(r.json).includes(PASSWORD), 'the password is returned')
    ok((await ann('GET', '/api/me')).json?.id === r.json.id, 'not signed in after signup')
    users.ann = r.json
  })
  await check('accounts: the same email twice is 409', async () => {
    ok(isError(await client()('POST', '/api/signup', { email: 'ann@example.com', password: 'another pass', name: 'A' }), 409), 'not 409')
  })
  await check('accounts: an invalid email, a short password, an empty name are 400', async () => {
    const c = client()
    ok(isError(await c('POST', '/api/signup', { email: 'no-at-sign', password: PASSWORD, name: 'X' }), 400), 'email')
    ok(isError(await c('POST', '/api/signup', { email: 'x@y', password: PASSWORD, name: 'X' }), 400), 'email without a dot')
    ok(isError(await c('POST', '/api/signup', { email: 'x@y.io', password: 'short', name: 'X' }), 400), 'password')
    ok(isError(await c('POST', '/api/signup', { email: 'x@y.io', password: PASSWORD, name: '   ' }), 400), 'name')
    ok(isError(await c('POST', '/api/signup', { email: 'x@y.io', password: PASSWORD, name: 'n'.repeat(61) }), 400), 'long name')
  })
  await check('accounts: invalid JSON is 400', async () => ok(isError(await client()('POST', '/api/signup', undefined, '{"email":'), 400), 'not 400'))
  const bob = client()
  const cat = client()
  await check('accounts: login sets an HttpOnly session cookie', async () => {
    await bob('POST', '/api/signup', { email: 'bob@example.com', password: PASSWORD, name: 'Bob' })
    await bob('POST', '/api/logout')
    const r = await bob('POST', '/api/login', { email: 'BOB@example.com', password: PASSWORD })
    ok(r.status === 200 && r.json?.email === 'bob@example.com', `status ${r.status}`)
    ok(r.setCookie.some((line) => /^session=/.test(line) && /httponly/i.test(line)), `cookies: ${r.setCookie.join(' | ')}`)
    users.bob = r.json
  })
  await check('accounts: a wrong password is 401', async () => ok(isError(await client()('POST', '/api/login', { email: 'bob@example.com', password: 'wrong password' }), 401), 'not 401'))
  await check('accounts: an unknown email is 401', async () => ok(isError(await client()('POST', '/api/login', { email: 'nobody@example.com', password: PASSWORD }), 401), 'not 401'))
  await check('accounts: without a session, me and projects are 401', async () => {
    const c = client()
    ok(isError(await c('GET', '/api/me'), 401), 'me')
    ok(isError(await c('GET', '/api/projects'), 401), 'projects')
    ok(isError(await c('POST', '/api/projects', { name: 'P', key: 'PP' }), 401), 'create')
  })
  await check('accounts: logout ends the session', async () => {
    const c = client()
    await c('POST', '/api/signup', { email: 'temp@example.com', password: PASSWORD, name: 'Temp' })
    const r = await c('POST', '/api/logout')
    ok(r.status === 204, `status ${r.status}`)
    ok((await c('GET', '/api/me')).status === 401, 'still signed in')
  })
  await cat('POST', '/api/signup', { email: 'cat@example.com', password: PASSWORD, name: 'Cat' })
  users.cat = (await cat('GET', '/api/me')).json
  return { ann, bob, cat, users }
}
