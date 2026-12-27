// The real holder on macOS, where it needs no session or permission: `npm test` on a Mac runs it
// (the lab runs no macOS in CI). Other caffeinate processes may hold the Mac at the same time (the
// person's own awake, a terminal's), so the test follows only the caffeinate its keeper started.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const AWAKE = new URL('../bin/awake', import.meta.url).pathname
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** The pids of every caffeinate holding an assertion now. */
const holders = () =>
  new Set(
    [
      ...spawnSync('pmset', ['-g', 'assertions'], { encoding: 'utf8' }).stdout.matchAll(
        /pid (\d+)\(caffeinate\)/g,
      ),
    ].map((m) => m[1]),
  )

test(
  'caffeinate holds while the keeper runs, and lets go after',
  { skip: process.platform !== 'darwin' },
  async () => {
    const before = holders()
    const env = {
      ...process.env,
      AWAKE_DIR: mkdtempSync(join(tmpdir(), 'awake-')),
      AWAKE_SECONDS: '2',
    }
    spawnSync(AWAKE, ['hook'], { input: '{}', env })
    await sleep(1000)
    assert.match(
      spawnSync(AWAKE, ['status'], { env, encoding: 'utf8' }).stdout,
      /^Awake: held by keeper/,
    )
    const ours = [...holders()].filter((pid) => !before.has(pid))
    assert.equal(ours.length, 1, `one new caffeinate holds the Mac, found ${ours.length}`)
    await sleep(3000)
    assert.ok(!holders().has(ours[0]), `caffeinate ${ours[0]} still holds after the keeper ended`)
  },
)
