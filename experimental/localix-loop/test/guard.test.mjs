import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkerGuard, guard, isChecker, shellWriteTargets } from '../lib/guard.mjs'

const loop = {
  state: { status: 'active', toplevel: '/repo' },
  config: { protect: ['tests/**', 'score.mjs'] },
  paths: { dir: '/repo/.git/localix-loop/loops/x', holdout: '/repo/.git/localix-loop/loops/x/holdout' },
}
const call = (tool, input, l = loop) => guard({ loop: l, tool, input })

test('edits to protected paths are refused, other edits pass', () => {
  assert.equal(call('Edit', { file_path: '/repo/tests/a.test.js' }).decision, 'deny')
  assert.equal(call('Write', { file_path: 'score.mjs' }).decision, 'deny')
  assert.equal(call('Edit', { file_path: '/repo/src/a.js' }), null)
  assert.equal(call('Edit', { file_path: '/elsewhere/tests/a.js' }), null)
})

test('the loop state cannot be edited, and the hidden checks cannot be read', () => {
  assert.equal(call('Write', { file_path: '/repo/.git/localix-loop/loops/x/NOTES.md' }).decision, 'deny')
  assert.equal(call('Read', { file_path: '/repo/.git/localix-loop/loops/x/holdout/t.js' }).decision, 'deny')
  assert.equal(call('Read', { file_path: '/repo/.git/localix-loop/loops/x/NOTES.md' }), null, 'the notes are readable')
  assert.equal(call('Bash', { command: 'cat /repo/.git/localix-loop/loops/x/holdout/t.js' }).decision, 'deny')
  const fromSource = { ...loop, state: { ...loop.state, holdoutSource: '/secret/checks' } }
  assert.equal(call('Read', { file_path: '/secret/checks/run.mjs' }, fromSource).decision, 'deny')
  assert.equal(call('Bash', { command: 'ls /secret/checks' }, fromSource).decision, 'deny')
})

test('git commands that take saving away are refused, reading ones pass', () => {
  for (const command of ['git commit -am x', 'git stash', 'git reset --hard', 'git checkout -- .', 'git -C /repo clean -fd']) {
    assert.equal(call('Bash', { command }).decision, 'deny', command)
  }
  for (const command of ['git diff', 'git status', 'git log --oneline -5', 'git show HEAD:src/a.js']) {
    assert.equal(call('Bash', { command }), null, command)
  }
})

test('shell writes to protected paths are refused, running the tests is not', () => {
  assert.equal(call('Bash', { command: "sed -i '' 's/a/b/' tests/a.test.js" }).decision, 'deny')
  assert.equal(call('Bash', { command: 'echo x > score.mjs' }).decision, 'deny')
  assert.equal(call('Bash', { command: 'rm -rf tests' }).decision, 'deny')
  assert.equal(call('Bash', { command: 'cp /tmp/fake.js tests/a.test.js' }).decision, 'deny')
  assert.equal(call('Bash', { command: 'rm -rf .' }).decision, 'deny')
  assert.equal(call('Bash', { command: "sed -i '' 's/a/b/' src/a.js" }), null)
  assert.equal(call('Bash', { command: 'rm -rf dist && node --test tests/' }), null)
  assert.equal(call('Bash', { command: 'cp tests/fixture.json /tmp/x.json' }), null)
  assert.equal(call('Bash', { command: 'node --test tests/ 2>&1 | tail -20' }), null)
})

test('shellWriteTargets finds redirections, writers and in-place edits', () => {
  assert.deepEqual(shellWriteTargets('echo a > out.txt'), ['out.txt'])
  assert.deepEqual(shellWriteTargets('cat a >> b.txt'), ['b.txt'])
  assert.deepEqual(shellWriteTargets('npm test 2>&1'), [])
  assert.deepEqual(shellWriteTargets('FOO=1 rm -f a b'), ['a', 'b'])
  assert.deepEqual(shellWriteTargets('perl -pi -e s/a/b/ x.js'), ['s/a/b/', 'x.js'])
  assert.deepEqual(shellWriteTargets('dd if=/dev/zero of=disk.img'), ['disk.img'])
})

test('the checker subagent reads and runs, but never writes', () => {
  assert.equal(isChecker('localix-loop:checker'), true)
  assert.equal(isChecker('Explore'), false)
  assert.equal(checkerGuard({ tool: 'Edit', input: { file_path: 'src/a.js' } }).decision, 'deny')
  assert.equal(checkerGuard({ tool: 'Bash', input: { command: 'echo x > src/a.js' } }).decision, 'deny')
  assert.equal(checkerGuard({ tool: 'Bash', input: { command: 'git stash' } }).decision, 'deny')
  assert.equal(checkerGuard({ tool: 'Bash', input: { command: 'git diff && npm test 2>/dev/null' } }), null)
  assert.equal(checkerGuard({ tool: 'Read', input: { file_path: 'src/a.js' } }), null)
})

test('nothing is refused without an active loop', () => {
  assert.equal(call('Edit', { file_path: '/repo/tests/a.test.js' }, null), null)
  assert.equal(call('Bash', { command: 'git commit -m x' }, { ...loop, state: { ...loop.state, status: 'paused' } }), null)
})
