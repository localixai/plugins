import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyDigest, feed, settle } from '../lib/digest.mjs'
import { rank, whereOf } from '../lib/rank.mjs'
import { brief, human, said } from './helpers.mjs'

const NOW = Date.UTC(2026, 11, 1, 12)
function entry(kind, session, agent, rows, meta = null) {
  const d = settle(rows.reduce((x, r) => feed(x, r), emptyDigest(kind)))
  return { kind, session, agent, path: `/p/${session}/${agent || 'main'}`, meta, d }
}
const view = (extra = {}) => ({ self: 'me', now: NOW, live: new Map(), busy: new Set(), ...extra })
// Each call makes new rows: transcripts that share a first row are copies of one another.
const drawerRows = () => [brief('Build the phone drawer full screen'), said('ok', [['Write', { file_path: '/w/src/drawer.tsx' }]]), said('done', [], { min: 2 })]
const drawerWork = drawerRows()
const otherWork = [brief('Fix the billing export'), said('ok', [['Write', { file_path: '/w/src/billing.ts' }]]), said('done', [], { min: 2 })]

test('the transcript that did the work comes first, with the reasons', () => {
  const got = rank([entry('sub', 'old', 'a1', drawerWork), entry('sub', 'old', 'a2', otherWork)], { text: 'drawer on a phone', files: [] }, view())
  assert.equal(got[0].id, 'a1')
  assert.equal(got.length, 1, 'one that matches nothing is not listed')
  assert.ok(got[0].terms.includes('drawer'))
})

test('a file the task touches counts most: written over read over nearby', () => {
  const read = [brief('Look around'), said('ok', [['Read', { file_path: '/w/src/drawer.tsx' }]]), said('x')]
  const near = [brief('Look around'), said('ok', [['Write', { file_path: '/w/src/swipe.ts' }]]), said('x')]
  const got = rank(
    [entry('sub', 'o', 'read', read), entry('sub', 'o', 'near', near), entry('sub', 'o', 'wrote', drawerWork)],
    { text: '', files: ['/w/src/drawer.tsx'] },
    view(),
  )
  assert.deepEqual(got.map((c) => c.id), ['wrote', 'read', 'near'])
  assert.deepEqual(got[0].files, ['wrote drawer.tsx'])
})

test('this session is left out, its subagents are "sub", running sessions are "peer"', () => {
  const v = view({ live: new Map([['peer1', { name: 'web', status: 'idle' }]]) })
  assert.equal(whereOf({ kind: 'main', session: 'me' }, v), null)
  assert.equal(whereOf({ kind: 'sub', session: 'me' }, v), 'sub')
  assert.equal(whereOf({ kind: 'main', session: 'peer1' }, v), 'peer')
  assert.equal(whereOf({ kind: 'main', session: 'gone' }, v), 'past')
  assert.equal(whereOf({ kind: 'sub', session: 'gone' }, v), 'past-sub')
})

test('a subagent at work in a running session is marked busy elsewhere', () => {
  const v = view({ live: new Map([['run', { name: 'web', status: 'busy' }]]) })
  const [c] = rank([entry('sub', 'run', 'a1', drawerWork, { finished: false })], { text: 'drawer' }, v)
  assert.equal(c.busy, 'busy elsewhere')
})

test('a copy and its original show once, the copy in this session first', () => {
  const orig = entry('sub', 'old', 'a1', drawerWork)
  const copy = { ...orig, session: 'me', path: '/p/me/a1' }
  const got = rank([orig, copy], { text: 'drawer' }, view())
  assert.equal(got.length, 1)
  assert.equal(got[0].where, 'sub')
})

test('an old transcript weighs less than a fresh one of the same work', () => {
  const fresh = entry('sub', 'x', 'fresh', drawerRows())
  const old = entry('sub', 'y', 'old', drawerRows())
  old.d = { ...old.d, last: old.d.last - 60 * 864e5 }
  const got = rank([old, fresh], { text: 'drawer phone' }, view())
  assert.equal(got[0].id, 'fresh')
  assert.ok(got[1].score > 0, 'still listed')
})

test('a person writing Russian finds the agent whose brief quoted them', () => {
  const ru = [human('сделай мобильную панель на весь экран'), said('ok'), said('x')]
  const [c] = rank([entry('main', 'old', '', ru)], { text: 'панель мобильная' }, view())
  assert.equal(c.id, 'old')
})

test('a file many transcripts wrote is weak evidence; a rare one is strong', () => {
  const wrote = (agent, path, task) => entry('sub', 'o', agent, [brief(task), said('ok', [['Write', { file_path: path }]]), said('x')])
  const pool = [wrote('rare', '/w/src/chip.tsx', 'fix the chip'), ...['c1', 'c2', 'c3', 'c4'].map((a) => wrote(a, '/w/docs/ui.md', `docs ${a}`))]
  const got = rank(pool, { text: 'x', files: ['src/chip.tsx', 'docs/ui.md'] }, view(), { limit: 10 })
  const rare = got.find((c) => c.id === 'rare')
  assert.equal(rare.fileStrong, true)
  assert.deepEqual(rare.files, ['wrote chip.tsx'])
  const common = got.find((c) => c.id === 'c1')
  assert.equal(common.fileStrong, false)
  assert.deepEqual(common.files, ['wrote ui.md (common)'])
})

test("a session that talked about everything loses to the agent whose task it was", () => {
  // Two turns, so it is not left out as too short to wake.
  const talk = 'drawer phone chip relay keys platform docker web mobile settings branch'
  const hub = [human('статус всего проекта'), said(talk), said(talk)]
  const focused = [brief('Fix the branch chip click in the title bar'), said('ok'), said('done')]
  const got = rank([entry('main', 'hub', '', hub), entry('sub', 'o', 'chip', focused)], { text: 'The branch chip does not open on click' }, view())
  assert.equal(got[0].id, 'chip')
  // The hub has the words too, but not in its tasks.
  assert.deepEqual(got.find((c) => c.id === 'hub').tasks, [])
})

test('the agent that wrote the file here outranks one that did alike-sounding work in another folder', () => {
  const at = (cwd) => (r) => ({ ...r, cwd })
  const elsewhere = [brief('Zebra stripe counter: count stripes, negative widths, the codeword'), said('ok', [['Write', { file_path: '/other/zebra/stripes.ts' }]]), said('negative widths return 0; codeword kept', [], { min: 2 })].map(at('/other'))
  const here = [brief('Zebra stripe counter'), said('ok', [['Write', { file_path: '/w/zebra/stripes.ts' }]]), said('done', [], { min: 2 })].map(at('/w'))
  const query = { text: 'Make countStripes in /w/zebra/stripes.ts return 0 for negative widths; say the codeword', files: ['/w/zebra/stripes.ts'], cwd: '/w' }
  const got = rank([entry('sub', 'o1', 'elsewhere', elsewhere), entry('sub', 'o2', 'here', here)], query, view())
  assert.deepEqual(got.map((c) => c.id), ['here', 'elsewhere'])
})

test('a folder the task names by name is not held against its agent', () => {
  const at = (cwd) => (r) => ({ ...r, cwd })
  const there = [brief('Collect the spring and blur durations'), said('ok', [['Write', { file_path: '/code/motion-kit/specs.ts' }]]), said('done', [], { min: 2 })].map(at('/code/motion-kit'))
  const query = (text) => ({ text, files: [], cwd: '/w' })
  const away = rank([entry('sub', 'o', 'there', there)], query('the spring and blur durations'), view())[0].score
  const named = rank([entry('sub', 'o', 'there', there)], query('the spring and blur durations from motion-kit'), view())[0].score
  assert.ok(named > away, `${named} > ${away}`)
})

test('an agent of another folder is marked away, unless it wrote its files here', () => {
  const at = (cwd) => (r) => ({ ...r, cwd })
  const work = (file) => [brief('Collect the spring and blur durations'), said('ok', [['Write', { file_path: file }]]), said('done', [], { min: 2 })].map(at('/code/motion-kit'))
  const query = { text: 'the spring and blur durations', files: [], cwd: '/w' }
  const away = (file, cwd = '/w') => rank([entry('sub', 'o', 'there', work(file))], { ...query, cwd }, view())[0].away
  assert.equal(away('/code/motion-kit/specs.ts'), true)
  assert.equal(away('/w/specs.ts'), false)
  assert.equal(away('/code/motion-kit/specs.ts', '/code'), false, 'the folder above it')
})

test("the words of the work's own folder are never its task words", () => {
  const at = (r) => ({ ...r, cwd: '/w/shop-QkeZ94' })
  const zebra = [brief('Zebra stripes: write /w/shop-QkeZ94/zebra/stripes.ts'), said('ok', [['Write', { file_path: '/w/shop-QkeZ94/zebra/stripes.ts' }]]), said('done', [], { min: 2 })].map(at)
  const query = { text: 'Giraffe neck: write /w/shop-QkeZ94/giraffe/neck.ts', files: ['/w/shop-QkeZ94/giraffe/neck.ts'], cwd: '/w/shop-QkeZ94' }
  const [c] = rank([entry('sub', 'o', 'zebra', zebra), entry('sub', 'o2', 'other', otherWork)], query, view())
  assert.equal(c.id, 'zebra')
  for (const w of ['shop', 'qke', 'z94']) assert.ok(!c.tasks.includes(w), `${w} says where, not what: ${c.tasks}`)
})
