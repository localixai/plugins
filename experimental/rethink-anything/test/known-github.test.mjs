import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pause, parse } from '../lib/known/github.mjs'
import { life } from '../lib/known/text.mjs'
import { LIMITS, place, starts } from '../lib/known/quota.mjs'
import { folder, gh, page, repo, scout } from './known-helpers.mjs'

test('however many ask at once, no minute holds more than the limit', () => {
  for (let seed = 1; seed < 200; seed += 1) {
    let x = seed
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647
    let now = 0
    const asked = Array.from({ length: 80 }, () => (now += Math.round(random() * 4000)))
    const at = starts(asked, 9)
    at.forEach((time, i) => {
      assert.ok(time >= asked[i] && time >= (at[i - 1] ?? 0))
      if (i >= 9) assert.ok(time - at[i - 9] >= 60_000)
    })
  }
})

test('processes that ask side by side get places of one queue', (t) => {
  const dir = folder(t)
  const now = 1_800_000_000_000
  const waits = Array.from({ length: LIMITS.code * 2 + 1 }, (_, i) => place(dir, 'code', now + i, `p${i}`))
  assert.ok(waits.slice(0, LIMITS.code).every((wait) => wait === 0))
  assert.ok(waits[LIMITS.code] > 59_000 && waits[LIMITS.code * 2] > 119_000)
  assert.equal(place(dir, 'search', now, 'other'), 0)
})

test('a limit is waited out once, by the time GitHub names', (t) => {
  assert.equal(pause({ status: 403, headers: { 'x-ratelimit-reset': '100' }, body: 'API rate limit exceeded' }, 95_000), 6000)
  assert.equal(pause({ status: 429, headers: { 'retry-after': '3' }, body: '' }), 3000)
  assert.equal(pause({ status: 403, headers: {}, body: 'Resource not accessible' }), undefined)
  assert.deepEqual(parse('HTTP/2.0 200 OK\r\nA: b: c\r\n\r\n{"x":\n\n1}'), { status: 200, headers: { a: 'b: c' }, body: '{"x":\n\n1}' })
  const fake = gh(t, [{ when: 'search', time: 1, status: 429, headers: { 'retry-after': '1' }, body: {} }, { when: 'search', body: page(repo('a/b', 'x')) }])
  assert.match(scout(t, { gh: fake }, 'find', 'x y').stdout, /- a\/b/)
  assert.equal(fake.calls().length, 4) // both searches, each refused once
})

test('what stars hide is said', () => {
  const now = Date.parse('2026-12-27')
  const text = life({ nameWithOwner: 'a/b', description: 'x', isArchived: false, isFork: false, stargazerCount: 90000, forkCount: 1, createdAt: '2020-01-01T0', pushedAt: '2024-06-01T00:00:00Z', licenseInfo: null, defaultBranchRef: { target: { history: { totalCount: 5 }, recent: { totalCount: 0 } } }, latestRelease: null, open: { totalCount: 1 }, closed: { totalCount: 1 }, merged: { totalCount: 1 }, unmerged: { totalCount: 1 } }, now)
  assert.match(text, /Mind: no push for 2\.6 years; no licence that GitHub recognises: look for one before you copy anything; no commit on its main branch in a year\./)
})

test('what was refused comes with the last words of people', (t) => {
  const thread = (number, pull, state_reason) => ({ number, title: 'Use FSEvents', html_url: 'u', repository_url: 'https://api.github.com/repos/n/n', state: 'closed', state_reason, updated_at: '2018-10-06T0', comments: 2, body: '', ...(pull && { pull_request: { merged_at: null } }) })
  const fake = gh(t, [
    { when: 'is:unmerged is:pr', body: page(thread(144, true)) },
    { when: 'not planned', body: page(thread(7, false, 'not_planned')) },
    { when: 'issues/144/comments', body: [{ user: { login: 'dev' }, created_at: '2018-10-06T0', body: 'It breaks what people expect.' }, { user: { login: 'ci[bot]' }, created_at: '2018-10-07T0', body: 'stale' }] },
    { when: 'issues/7/comments', body: [] },
  ])
  const { stdout } = scout(t, { gh: fake }, 'tried', '--repo', 'n/n', 'fsevents')
  assert.match(stdout, /n\/n#144: Use FSEvents[^\n]*\n {2}dev, 2018-10-06: It breaks what people expect\./)
  assert.doesNotMatch(stdout, /stale/)
  assert.match(fake.calls()[0] + fake.calls()[1], /repo:n\/n/)
})
