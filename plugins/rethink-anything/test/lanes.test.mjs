import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { test } from 'node:test'
import { run } from '../lib/run.mjs'
import { start } from '../lib/start.mjs'
import { begin, folder, opened, program, project, tryIt, write } from './helpers.mjs'

test('what a build makes stays for every run, whatever its name', (t) => {
  const build = 'mkdir -p "src/[id]" && cp prog.sh "src/[id]/run *.sh"'
  const cwd = opened(t, { build, scenarios: [{ name: 's', run: 'sh "src/[id]/run *.sh" {seed}' }] }, { 'src/keep.txt': '' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
})

test('a build may write into files git tracks, and every run finds them so', (t) => {
  const cwd = opened(t, { build: 'cat prog.sh > made.sh', scenarios: [{ name: 's', run: 'sh made.sh {seed}' }] }, { 'made.sh': 'exit 5\n' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
})

test('a shared folder is linked also where git tracks a part of it', (t) => {
  const cwd = project(t, { share: ['models'], scenarios: [{ name: 's', run: 'cat models/weights models/README && sh prog.sh {seed}' }] }, { '.gitignore': 'weights\n', 'models/README': 'about\n', 'models/weights': 'big\n' })
  assert.ok(begin(t, cwd).search)
  write(cwd, { 'models/weights': 'big\n' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
})

test('a system that does not run in a clean checkout is told so', (t) => {
  const cwd = project(t, {}, { '.gitignore': 'data\n', data: 'x', 'prog.sh': 'cat data || exit 1\necho "cost: 1"\n' })
  assert.throws(() => start({ cwd, sessionId: 's' }), /does not run in a clean checkout[^]*name it in `share`/)
})

test('a link that leads nowhere is a wrong answer and no crash', (t) => {
  const cwd = opened(t)
  assert.equal(tryIt(cwd, { 'prog.sh': `ln -s nowhere "$RETHINK_OUT/x"\n${program(10)}` }).verdict, 'wrong')
})

test('the person’s own links and names with spaces survive', (t) => {
  const cwd = opened(t, {}, { 'a folder/ünï.txt': 'x' })
  symlinkSync('prog.sh', join(cwd, 'link'))
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
  assert.ok(existsSync(join(cwd, 'link')) && existsSync(join(cwd, 'a folder/ünï.txt')))
})

test('what a killed judge left running is stopped before the next run', async (t) => {
  const dir = folder(t)
  const pid = join(dir, 'pid')
  const code = `import { run } from ${JSON.stringify(new URL('../lib/run.mjs', import.meta.url).href)}
    run('sleep 47 & sleep 48', { cwd: '/', timeoutSec: 60, dir: ${JSON.stringify(join(dir, 'a'))}, pid: ${JSON.stringify(pid)} })`
  const judge = spawn('node', ['--input-type=module', '-e', code])
  while (!existsSync(pid)) await sleep(20)
  judge.kill('SIGKILL')
  await sleep(50)
  const options = { cwd: '/', timeoutSec: 10, pid }
  run('true', { ...options, dir: join(dir, 'b') })
  assert.equal(run('pgrep -f "sleep 4[78]"', { ...options, dir: join(dir, 'c') }).ok, false)
  assert.equal(existsSync(pid), false)
})
