import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { test } from 'node:test'
import { git } from '../lib/git.mjs'
import { folder } from './helpers.mjs'

const store = new URL('../lib/store.mjs', import.meta.url).href

/** A process that works alone in `repo` for `ms`, and what it said. */
function worker(dir, repo, name, ms = 200) {
  const code = `import { appendFileSync } from 'node:fs'
    import { alone } from ${JSON.stringify(store)}
    const say = (what) => appendFileSync(${JSON.stringify(join(dir, 'log'))}, '${name} ' + what + '\\n')
    alone(${JSON.stringify(join(dir, repo))}, () => { say('in'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms}); say('out') })`
  const child = spawn('node', ['--input-type=module', '-e', code], { env: { ...process.env, RETHINK_ANYTHING_LOCK: join(dir, 'lock') } })
  let said = ''
  child.stderr.on('data', (part) => (said += part))
  return { child, done: new Promise((resolve) => child.on('exit', (status) => resolve({ status, said }))) }
}

function repositories(t) {
  const dir = folder(t)
  for (const repo of ['one', 'two']) {
    mkdirSync(join(dir, repo))
    git(join(dir, repo), ['init', '-q'])
  }
  return dir
}

const log = (dir) => readFileSync(join(dir, 'log'), 'utf8').trim().split('\n').map((line) => line.split(' '))

test('two searches never measure at once, in one repository or in two', async (t) => {
  const dir = repositories(t)
  const ended = await Promise.all([worker(dir, 'one', 'a'), worker(dir, 'one', 'b'), worker(dir, 'two', 'c')].map(({ done }) => done))
  assert.deepEqual(ended.map(({ status }) => status), [0, 0, 0])
  const said = log(dir)
  assert.equal(said.length, 6)
  for (let i = 0; i < said.length; i += 2) assert.deepEqual([said[i][1], said[i + 1]], ['in', [said[i][0], 'out']])
  assert.match(ended.map((end) => end.said).join(''), /waiting for process \d+, which is measuring/)
})

test('the lock of a process that was killed is free at once', async (t) => {
  const dir = repositories(t)
  const holder = worker(dir, 'one', 'a', 60_000)
  while (!existsSync(join(dir, 'log'))) await sleep(20)
  const next = worker(dir, 'one', 'b')
  holder.child.kill('SIGKILL')
  assert.equal((await next.done).status, 0)
  assert.deepEqual(log(dir), [['a', 'in'], ['b', 'in'], ['b', 'out']])
})
