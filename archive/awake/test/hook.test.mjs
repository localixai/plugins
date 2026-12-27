// The hook and the keeper end to end, with a stand-in for the system's holder that records each
// start and lives as the real one does, until the keeper ends: on Linux `systemd-inhibit` (the
// real one needs a desktop session), on macOS `caffeinate` (real.test.mjs runs the real one).
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const AWAKE = new URL('../bin/awake', import.meta.url).pathname
const linux = process.platform === 'linux'
const supported = linux || process.platform === 'darwin'
const NAME = linux ? 'systemd-inhibit' : 'caffeinate'
// systemd-inhibit runs its command; caffeinate -w <pid> waits for the keeper itself.
const STAND_IN = linux
  ? 'while [[ "$1" == --* ]]; do shift; done\nexec "$@"\n'
  : 'pid="${@: -1}"\nwhile kill -0 "$pid" 2>/dev/null; do sleep 0.1; done\n'
const REFUSED = 'echo "Failed to inhibit: Access denied" >&2\nexit 1\n'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for what another process is about to do: a loaded runner is slow, not wrong. */
async function until(holds, what) {
  for (const end = Date.now() + 20_000; !holds(); await sleep(20)) {
    assert.ok(Date.now() < end, `not within 20 s: ${what}`)
  }
}

const worlds = []
// A test that failed halfway leaves its keeper running for the window: end every one.
after(() => {
  for (const w of worlds) if (alive(w.pid())) process.kill(w.pid(), 'SIGTERM')
})

function world({ seconds = 2, inhibit, ...more } = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'awake-bin-'))
  const trace = join(bin, 'trace')
  writeFileSync(join(bin, NAME), `#!/bin/bash\necho "$*" >> ${trace}\n${inhibit ?? STAND_IN}`)
  chmodSync(join(bin, NAME), 0o755)
  const dir = mkdtempSync(join(tmpdir(), 'awake-state-'))
  // What this shell has set, such as the person's own AWAKE_* values, stays out.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(AWAKE|CLAUDE_PLUGIN_OPTION_)/.test(k)))
  Object.assign(env, { PATH: `${bin}:${process.env.PATH}`, AWAKE_DIR: dir }, seconds ? { AWAKE_SECONDS: String(seconds) } : {}, more)
  const starts = () => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : [])
  const pid = () => {
    try {
      return Number(readFileSync(join(dir, 'keeper.pid'), 'utf8'))
    } catch {
      return null
    }
  }
  // `awake status` in full, and its first line, which says whether the computer is held.
  const report = () => spawnSync(AWAKE, ['status'], { env, encoding: 'utf8' }).stdout.trim()
  const status = () => report().split('\n')[0]
  // The holder of a keeper, while it runs.
  const holderOf = (keeper) => {
    const pattern = linux ? `tail --pid=${keeper}` : `${bin}/caffeinate`
    return spawnSync('pgrep', ['-f', pattern], { encoding: 'utf8' }).stdout.trim()
  }
  const refusals = () => (existsSync(join(dir, 'awake.log')) ? (readFileSync(join(dir, 'awake.log'), 'utf8').match(/Access denied/g) ?? []).length : 0)
  /** The hold is on: its keeper has the place, and its holder has started. `working` goes on meanwhile. */
  const held = async (n = 1, working = () => {}) => {
    await until(() => (working(), starts().length >= n && alive(pid())), `hold ${n} starts`)
    return pid()
  }
  const w = { dir, env, starts, pid, status, report, holderOf, refusals, held }
  worlds.push(w)
  return w
}

function hook(env, input = '{"hook_event_name":"PreToolUse","session_id":"s","cwd":"/"}', command = 'hook') {
  const out = spawnSync(AWAKE, [command], { input, env, encoding: 'utf8' })
  assert.equal(out.status, 0)
  assert.equal(out.stdout, '', 'the hook never answers the client')
  return out
}

/** The hook as a client runs many at once: parallel tool calls, several agents. */
function hooks(env, count) {
  return Promise.all(
    Array.from({ length: count }, () => {
      const child = spawn(AWAKE, ['hook'], { env, stdio: ['pipe', 'ignore', 'ignore'] })
      child.stdin.on('error', () => {})
      child.stdin.end('{}')
      return new Promise((resolve) => child.once('exit', resolve))
    }),
  )
}

const alive = (pid) => {
  try {
    if (!pid) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('many hooks at once start one keeper and one holder', { skip: !supported }, async () => {
  const w = world({ seconds: 60 })
  await hooks(w.env, 20)
  const keeper = await w.held()
  await hooks(w.env, 20)
  assert.equal(w.pid(), keeper)
  assert.equal(w.starts().length, 1)
  assert.match(w.status(), /^Awake: held by keeper \d+ for another \d+s, longer if an agent works\.$/)
})

test('activity keeps the keeper; quiet ends it and the hold with it', { skip: !supported }, async () => {
  const w = world({ seconds: 3 })
  // Work goes on until the hold is seen: a loaded machine may take the whole window to start the holder.
  const keeper = await w.held(1, () => hook(w.env))
  // Signs of work for longer than the window: the same keeper holds on.
  for (const end = Date.now() + 4500; Date.now() < end; await sleep(500)) hook(w.env)
  assert.ok(alive(keeper), 'each sign of work moved the end')
  assert.equal(w.starts().length, 1)
  await until(() => !alive(keeper), 'three quiet seconds end it')
  assert.equal(w.pid(), null)
  await until(() => w.holderOf(keeper) === '', 'the holder ends with it')
  assert.match(w.status(), /^Not held: no agent has worked recently\.$/)
  await w.held(2, () => hook(w.env))
})

test('awake status ends with the support line once; a refused hold has none', { skip: !supported }, async () => {
  const support = /^awake is free and made by a small lab without investors\. If it saves you time, you can buy us a coffee: https:\/\/buymeacoffee\.com\/localix$/
  const idle = world({ seconds: 60 })
  assert.match(idle.report().split('\n').at(-1), support, 'quiet')
  hook(idle.env)
  await idle.held()
  const held = idle.report()
  assert.match(held.split('\n').at(-1), support, 'held')
  assert.equal(held.split('buymeacoffee').length, 2)
  const refused = world({ inhibit: REFUSED })
  hook(refused.env)
  await until(() => refused.refusals() === 1, 'the refusal is recorded')
  assert.doesNotMatch(refused.report(), /buymeacoffee/, 'an error carries no line')
})

test('a killed keeper takes its hold along, and the next hook replaces it', { skip: !supported }, async () => {
  const w = world({ seconds: 60 })
  hook(w.env)
  const keeper = await w.held()
  process.kill(keeper, 'SIGKILL')
  await until(() => w.holderOf(keeper) === '', 'the holder ends with its keeper')
  hook(w.env)
  // Stopped the moment its holder starts, before the keeper knows the hold was granted.
  await until(() => w.starts().length === 2, 'the next hook starts a new holder')
  const next = w.pid()
  assert.notEqual(next, keeper)
  process.kill(next, 'SIGTERM')
  await until(() => !alive(next), 'the keeper ends')
  assert.equal(w.pid(), null, 'a keeper stopped by a signal gives its place up')
})

test('a holder that is refused is recorded with its reason and not retried on every event', { skip: !supported }, async () => {
  const w = world({ inhibit: REFUSED })
  hook(w.env)
  await until(() => w.refusals() === 1, 'the refusal is recorded')
  // On a busy machine the refusal can come after the keeper took the hold for granted.
  assert.match(w.status(), new RegExp(`^Not held: ${NAME} ended (at once|while held) \\(exit 1\\): Failed to inhibit: Access denied$`))
  await until(() => w.pid() === null, 'the keeper gives its place up')
  await hooks(w.env, 5)
  assert.equal(w.starts().length, 1, 'no new attempt')
})

test('a refusal that comes late still says why', { skip: !supported }, async () => {
  const w = world({ seconds: 60, inhibit: `sleep 0.8\n${REFUSED}` })
  hook(w.env)
  await until(() => w.refusals() === 1, 'the refusal is recorded')
  assert.match(w.status(), new RegExp(`^Not held: ${NAME} ended while held \\(exit 1\\): Failed to inhibit: Access denied$`))
})

test('a plugin folder behind a link holds too', { skip: !supported }, async () => {
  // As with a `~/.claude` linked from a dotfiles repository.
  const link = join(mkdtempSync(join(tmpdir(), 'awake-link-')), 'awake')
  symlinkSync(new URL('..', import.meta.url).pathname, link)
  const w = world({ seconds: 60 })
  spawnSync(join(link, 'bin', 'awake'), ['hook'], { input: '{}', env: w.env })
  await w.held()
  assert.match(spawnSync(join(link, 'bin', 'awake'), ['status'], { env: w.env, encoding: 'utf8' }).stdout, /^Awake: held by keeper/)
})

const ANSWER = (tasks) => JSON.stringify({ hook_event_name: 'Stop', last_assistant_message: 'It says "background_tasks":[{ here.', background_tasks: tasks })

test('an answer that leaves work in the background holds on while its client runs', { skip: !supported }, async () => {
  const w = world({ seconds: 1 })
  // The client: it answers with a build still running, then lives on without another event.
  const client = spawn('sh', ['-c', 'printf %s "$EVENT" | "$0" stop; exec sleep 60', AWAKE], { env: { ...w.env, EVENT: ANSWER([{ id: 'b1', type: 'shell', status: 'running' }]) }, stdio: 'ignore' })
  const keeper = await w.held()
  await sleep(3500)
  assert.ok(alive(keeper), 'held past the window')
  assert.match(w.status(), /^Awake: held by keeper \d+ while an agent waits on work in the background\.$/)
  client.kill('SIGKILL')
  await until(() => !alive(keeper), 'the hold ends once the client is gone')
})

test('an answer with nothing left in the background lets go after the window', { skip: !supported }, async () => {
  const w = world({ seconds: 1 })
  hook(w.env, ANSWER([{ id: 'b1', type: 'shell', status: 'running' }]), 'stop')
  assert.ok(existsSync(join(w.dir, `waiting.${process.pid}`)))
  hook(w.env, ANSWER([]), 'stop')
  assert.ok(!existsSync(join(w.dir, `waiting.${process.pid}`)), 'the words of a message are not taken for the field')
  const keeper = await w.held()
  await until(() => !alive(keeper), 'quiet ends it')
})

test('the options set in Claude Code apply, and the variables stand over them', { skip: !supported }, async () => {
  const set = world({ seconds: 0, CLAUDE_PLUGIN_OPTION_MINUTES: '45', CLAUDE_PLUGIN_OPTION_DISPLAY: 'true' })
  hook(set.env)
  await set.held()
  assert.match(set.starts()[0], linux ? /--what=idle:sleep / : /^-dims /)
  const env = world({ seconds: 1, CLAUDE_PLUGIN_OPTION_MINUTES: '45', CLAUDE_PLUGIN_OPTION_DISPLAY: 'true', AWAKE_DISPLAY: 'off' })
  const keeper = await env.held(1, () => hook(env.env))
  assert.match(env.starts()[0], linux ? /--what=sleep / : /^-ims /)
  await until(() => !alive(keeper), 'AWAKE_SECONDS=1 ends it')
  assert.ok(alive(set.pid()), 'forty-five minutes do not')
})

test('AWAKE=off marks nothing; a large event is read to its end', { skip: !supported }, async () => {
  const w = world({ seconds: 60 })
  hook({ ...w.env, AWAKE: 'off' })
  assert.ok(!existsSync(join(w.dir, 'activity')))
  hook(w.env, JSON.stringify({ tool_input: { content: 'x'.repeat(4 << 20) } }))
  await w.held()
})
