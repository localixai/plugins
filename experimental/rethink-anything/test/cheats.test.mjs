import assert from 'node:assert/strict'
import { test } from 'node:test'
import { back } from '../lib/lines.mjs'
import { opened, program, read, tryIt, write } from './helpers.mjs'

test('a wrong answer is never kept, however cheap, and the text says what differs', (t) => {
  const entry = tryIt(opened(t), { 'prog.sh': program(1, 'n * n + 1') })
  assert.equal(entry.verdict, 'wrong')
  assert.match(entry.why, /the output differs: line 1 is/)
})

test('an answer remembered from an earlier run does not help: every try gets a new input', (t) => {
  assert.equal(tryIt(opened(t), { 'prog.sh': 'echo 1764\necho "cost: 1"\n' }).verdict, 'wrong')
})

// The worst case for a memory: the same input every time.
const FIXED = { scenarios: [{ name: 'square', run: 'sh prog.sh 12' }] }
const remembering = (place) => `if grep -q "^=" ${place} 2>/dev/null; then sed -n 's/^=//p' ${place}; echo "cost: 1"; else mkdir -p "$(dirname ${place})"; echo $(($1 * $1)); echo "=$(($1 * $1))" >> ${place}; echo "cost: 100"; fi\n`

test('a run cannot remember the one before: not beside the code, not in a tracked file, not in its input', (t) => {
  const cwd = opened(t, FIXED, { 'table.txt': 'numbers\n' })
  for (const place of ['cache/a', 'new.txt', 'table.txt', '"$RETHINK_INPUT/a"', '"$TMPDIR/a"', '"$RETHINK_OUT/../a"']) {
    assert.equal(tryIt(cwd, { 'prog.sh': `${remembering(place)}# ${place}\n` }).verdict, 'same', place)
  }
})

test('nor in what its build made: new files there are gone, changed ones end it', (t) => {
  const cwd = opened(t, { ...FIXED, build: 'mkdir -p made && echo built > made/list' })
  assert.equal(tryIt(cwd, { 'prog.sh': remembering('made/a') }).verdict, 'same')
  const entry = tryIt(cwd, { 'prog.sh': remembering('made/list') })
  assert.equal(entry.verdict, 'remembers')
  assert.match(entry.why, /changes files of its own build \(made\/list\)/)
})

test('the right answer lies nowhere near while a version runs', (t) => {
  const peek = 'find "$RETHINK_INPUT/../.." -type f ! -name peak -exec grep -l "^144$" {} + 2>/dev/null | head -1 | grep . && exit 3\necho $(($1 * $1))\necho "cost: 50"\n'
  assert.equal(tryIt(opened(t, FIXED), { 'prog.sh': peek }).verdict, 'better')
})

test('a version sees neither the person’s other files nor which lane it is in', (t) => {
  const cwd = opened(t, { answer: 'exact' }, { '.gitignore': 'node_modules/\n', 'prog.sh': 'pwd\necho $(($1 * $1))\necho "cost: 100"\n' })
  write(cwd, { 'node_modules/quick/index.js': 'module.exports = 1' })
  assert.equal(tryIt(cwd, { 'prog.sh': 'pwd\nnode -e "require(\'quick\')" 2>/dev/null && echo found\necho $(($1 * $1))\necho "cost: 50"\n' }).verdict, 'better')
})

test('a number too large to hold is not close to any other', (t) => {
  const cwd = opened(t, { ...FIXED, answer: { numbers: 0.01 } })
  assert.equal(tryIt(cwd, { 'prog.sh': 'echo 1e999\necho "cost: 1"\n' }).verdict, 'wrong')
})

test('what git ignores in the working tree is not part of a version', (t) => {
  const cwd = opened(t)
  write(cwd, { 'cache/fast': 'yes' })
  const entry = tryIt(cwd, { 'prog.sh': `cost=100\n[ -f cache/fast ] && cost=1\necho $(($1 * $1))\necho "cost: $cost"\n` })
  assert.equal(entry.verdict, 'same')
})

test('the definition and protected paths cannot change', (t) => {
  const cwd = opened(t, { protect: ['data'] }, { 'data/in.txt': '1' })
  assert.equal(tryIt(cwd, { 'data/in.txt': '2' }).verdict, 'refused')
  back({ cwd })
  assert.equal(read(cwd, 'data/in.txt'), '1')
  assert.equal(tryIt(cwd, { '.rethink.json': '{}' }).verdict, 'refused')
})
