import assert from 'node:assert/strict'
import { test } from 'node:test'
import { about, join, looser } from '../lib/known/find.mjs'
import { folder, gh, page, repo, scout } from './known-helpers.mjs'

test('words are sent as words, never as one phrase', (t) => {
  const fake = gh(t, [{ when: 'search/repositories', body: page(repo('quickemu-project/quickemu', 'Run Windows machines')) }])
  const { stdout, status } = scout(t, { gh: fake }, 'find', 'quickemu windows')
  assert.equal(status, 0)
  assert.match(stdout, /quickemu-project\/quickemu \[10★/)
  const calls = fake.calls().sort()
  assert.match(calls[0], /-f q=quickemu windows -f/)
  assert.match(calls[1], /-f q=quickemu windows in:name,description,topics,readme -f/)
  assert.doesNotMatch(calls.join(' '), /"/)
})

test('a search that finds nothing is loosened, and says so', (t) => {
  const fake = gh(t, [{ when: 'readme', body: page() }, { when: 'q=moe streaming metal ', body: page() }, { when: 'q=moe metal ', body: page(repo('a/moe', 'moe on metal')) }, { when: 'search', body: page() }])
  const { stdout } = scout(t, { gh: fake }, 'find', 'moe streaming metal')
  assert.match(stdout, /0 ← moe streaming metal\n/)
  assert.match(stdout, /1 ← moe metal \(loosened\)/)
  assert.match(stdout, /- a\/moe/)
  assert.deepEqual(looser('two words'), [])
  assert.deepEqual(looser('a proof language:rust of termination here'), ['a language:rust of termination here', 'a proof language:rust of here', 'a proof language:rust of termination'])
})

test('nothing found is not said to be nothing there, and a failure is not an empty answer', (t) => {
  const none = scout(t, { gh: gh(t, [{ when: 'search', body: page() }]) }, 'find', 'zzz')
  assert.match(none.stdout, /not "it does not exist"/)
  assert.equal(none.status, 0)
  const failed = scout(t, { gh: gh(t, [{ when: 'search', status: 422, body: { message: 'Validation Failed' } }]) }, 'find', 'zzz')
  assert.match(failed.stdout, /FAILED \(GitHub answered 422/)
  assert.match(failed.stdout, /says nothing about what exists/)
  assert.equal(failed.status, 1)
  assert.match(scout(t, {}, 'find', 'zzz').stdout, /`gh` is not here/)
})

test('what is about the words comes before what is only famous or lists every word', () => {
  const item = (id, text, stars) => ({ id, text, stars, topics: [] })
  const stuffed = item('x/list', `${'other things '.repeat(90)} acp agent daemon`, 3400)
  const fits = item('s/hydra-acp', 'Multi-client ACP daemon for coding agents', 60)
  assert.ok(about(fits, ['acp', 'agent', 'daemon']) > 5 * about(stuffed, ['acp', 'agent', 'daemon']))
  assert.equal(join([{ query: 'acp agent daemon', items: [stuffed, fits] }])[0].id, 's/hydra-acp')
  const both = join([{ query: 'a b', items: [item('one/a-b', 'a b', 1), item('two/a-b', 'a b', 1)] }, { query: 'a c', items: [item('two/a-b', 'a b', 1)] }])
  assert.deepEqual([both[0].id, both[0].by], ['two/a-b', 2])
})

test('answers are kept for a day, the log has every search, findings come back', (t) => {
  const fake = gh(t, [{ when: 'search', body: page(repo('a/b', 'x')) }])
  const [home, cwd] = [folder(t), folder(t)]
  const at = { gh: fake, home, cwd }
  scout(t, at, 'find', 'vector store')
  scout(t, at, 'find', 'vector store')
  assert.equal(fake.calls().length, 2)
  assert.deepEqual(scout(t, at, 'log').stdout.trim().split('\n').sort(), ['repos, READMEs too: vector store → 1', 'repos, READMEs too: vector store → 1', 'repos: vector store → 1', 'repos: vector store → 1'])
  const file = `${cwd}/f.md`
  t.mock.method(console, 'log', () => {})
  assert.match(scout(t, at, 'keep', 'missing.md').stderr, /no such file/)
  return import('node:fs').then(({ writeFileSync }) => {
    writeFileSync(file, '# Vector stores in Rust\nlance won.\n')
    assert.match(scout(t, at, 'keep', file).stdout, /vector-stores-in-rust\.md/)
    assert.match(scout(t, at, 'recall', 'vector').stdout, /Vector stores in Rust/)
    assert.match(scout(t, at, 'find', 'vector store').stdout, /Kept from before: Vector stores in Rust/)
    assert.match(scout(t, at, 'recall', 'keyboards').stdout, /Nothing kept/)
  })
})

test('a mistake is told in words', (t) => {
  assert.match(scout(t, {}, 'find').stderr, /say the words to look for/)
  assert.match(scout(t, {}, 'find', '--in', 'moon', 'x').stderr, /no place moon: repos, code/)
  assert.match(scout(t, {}, 'life', 'nothing').stderr, /not owner\/name/)
  assert.equal(scout(t, {}, 'toString').status, 2)
  assert.match(scout(t, {}, 'find', '--help').stdout, /scout log [^\n]*\n\nGitHub qualifiers[^\n]*\n+$/)
})
