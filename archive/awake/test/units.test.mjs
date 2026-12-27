import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { holder } from '../lib/holder.mjs'
import { claim, DEFAULT_SECONDS, keeper, release, waiting, windowSeconds } from '../lib/state.mjs'

test('macOS holds with caffeinate tied to the keeper', () => {
  // The display sleeps and locks as the system is set, unless the person asks for it to stay on.
  assert.deepEqual(holder('darwin', 42, {}), ['caffeinate', '-ims', '-w', '42'])
  assert.deepEqual(holder('darwin', 42, { AWAKE_DISPLAY: 'on' }), ['caffeinate', '-dims', '-w', '42'])
  assert.deepEqual(holder('darwin', 42, { AWAKE_DISPLAY: 'off', AWAKE_CAFFEINATE_FLAGS: '-i -s' }), ['caffeinate', '-i', '-s', '-w', '42'])
})

test('Linux holds with systemd-inhibit when it is installed', () => {
  const bin = mkdtempSync(join(tmpdir(), 'awake-bin-'))
  writeFileSync(join(bin, 'systemd-inhibit'), '')
  chmodSync(join(bin, 'systemd-inhibit'), 0o755)
  const argv = holder('linux', 42, { PATH: bin })
  assert.equal(argv[0], 'systemd-inhibit')
  assert.ok(argv.includes('--what=sleep'))
  assert.ok(holder('linux', 42, { PATH: bin, AWAKE_DISPLAY: 'on' }).includes('--what=idle:sleep'))
  assert.deepEqual(argv.slice(-4), ['tail', '--pid=42', '-f', '/dev/null'])
  assert.equal(holder('linux', 42, { PATH: '/nonexistent' }), null)
  assert.equal(holder('win32', 42, {}), null)
})

test('the window is AWAKE_SECONDS when it is a positive whole number', () => {
  assert.equal(windowSeconds({}), DEFAULT_SECONDS)
  assert.equal(windowSeconds({ AWAKE_SECONDS: '60' }), 60)
  for (const value of ['0', '-5', '1.5', 'soon']) {
    assert.equal(windowSeconds({ AWAKE_SECONDS: value }), DEFAULT_SECONDS)
  }
})

test('an agent waits on background work while the client that said so runs; marks of gone ones are cleared', () => {
  const dir = mkdtempSync(join(tmpdir(), 'awake-state-'))
  assert.equal(waiting(dir), false)
  assert.equal(waiting(join(dir, 'absent')), false)
  writeFileSync(join(dir, 'waiting.999999999'), '')
  writeFileSync(join(dir, 'waiting.soon'), '')
  assert.equal(waiting(dir), false)
  assert.deepEqual(readdirSync(dir), ['waiting.soon'], 'only its own marks are touched')
  writeFileSync(join(dir, `waiting.${process.pid}`), '')
  assert.equal(waiting(dir), true)
})

test('one keeper at a time; a gone one is replaced', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'awake-state-'))
  assert.equal(await claim(dir), process.pid)
  assert.equal(keeper(dir), process.pid)
  writeFileSync(join(dir, 'keeper.pid'), `${process.ppid}\n`)
  assert.equal(await claim(dir, () => 1), null, 'a live keeper keeps its place')
  writeFileSync(join(dir, 'keeper.pid'), '999999999\n')
  assert.equal(keeper(dir), null)
  assert.equal(await claim(dir), process.pid)
  release(dir)
  assert.equal(keeper(dir), null)
})
