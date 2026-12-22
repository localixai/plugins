import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyOps } from '../lib/apply.mjs'
import { clean, ids, only } from './rules-fixture.mjs'

test('unset compact window warns and offers a user-level fix', () => {
  const s = clean()
  delete s.settings.user.autoCompactWindow
  const f = only(s, 'compact-window-unset')
  assert.equal(f.severity, 'warn')
  assert.deepEqual(f.fixes[0].ops[0], { op: 'set', key: 'autoCompactWindow', value: 400000 })
})

test('a window set in modelSettings, the env var or settings counts as set; "auto" does not', () => {
  const a = clean()
  delete a.settings.user.autoCompactWindow
  a.settings.user.modelSettings = { 'claude-sonnet-5-5': { autoCompactWindow: 300000 } }
  assert.ok(!ids(a).includes('compact-window-unset'))
  a.settings.user.modelSettings = { 'claude-sonnet-5-5': { autoCompactWindow: 'auto' } }
  assert.ok(ids(a).includes('compact-window-unset'))
  const b = clean()
  delete b.settings.user.autoCompactWindow
  b.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = '300k'
  assert.ok(!ids(b).includes('compact-window-unset'))
})

test('the unset-window warning is about 1M windows: not on a 200K model', () => {
  const s = clean()
  delete s.settings.user.autoCompactWindow
  s.settings.user.model = 'claude-sonnet-4-6'
  assert.ok(!ids(s).includes('compact-window-unset'))
  s.settings.user.model = 'claude-sonnet-4-6[1m]'
  assert.ok(ids(s).includes('compact-window-unset'), 'a 4.6 model run at 1M compacts late too')
  s.settings.user.model = 'claude-opus-4-7'
  assert.ok(ids(s).includes('compact-window-unset'))
  delete s.settings.user.model
  assert.ok(ids(s).includes('compact-window-unset'), 'the plan default is a 1M model')
})

test('since 2.1.334 an unset window is Claude Code’s own 400K: nothing to say; an unknown version reads as the current one', () => {
  for (const version of ['2.1.334', '2.1.354', null]) {
    const s = clean({ version })
    delete s.settings.user.autoCompactWindow
    assert.ok(!ids(s).some((id) => id.startsWith('compact-window')), String(version))
  }
  const old = clean({ version: '2.1.333' })
  delete old.settings.user.autoCompactWindow
  assert.match(only(old, 'compact-window-unset').detail, /yours is 2\.1\.333/)
})

const at354 = (over = {}) => {
  const s = clean({ version: '2.1.354', ...over })
  delete s.settings.user.autoCompactWindow
  return s
}

test('a window saved above Claude Code’s own 400K is reported, with a fix that unsets it where it is', () => {
  const s = at354()
  // What "Keep" in the one-time prompt, or /autocompact 1M, writes.
  s.settings.user.modelSettings = { 'claude-opus-5-6': { effortLevel: 'high', autoCompactWindow: 1000000 }, 'claude-sonnet-5-6': { autoCompactWindow: 400000 } }
  const f = only(s, 'compact-window-large')
  assert.equal(f.severity, 'warn')
  assert.match(f.title, /set to 1M/)
  assert.match(f.detail, /1M for claude-opus-5-6 \(user settings\)/)
  assert.match(f.detail, /waits until about 967K/)
  assert.doesNotMatch(f.detail, /sonnet/, 'a window at the default is no finding')
  assert.deepEqual(f.fixes, [{ scope: 'user', inPlace: true, ops: [{ op: 'unset', key: 'modelSettings.claude-opus-5-6.autoCompactWindow' }] }])
  assert.deepEqual(applyOps(s.settings.user, f.fixes[0].ops).modelSettings['claude-opus-5-6'], { effortLevel: 'high' }, 'the rest of the entry stays')
  const every = at354()
  every.settings.project.autoCompactWindow = 600000
  assert.match(only(every, 'compact-window-large').detail, /600K for every model \(project settings\)/)
  assert.deepEqual(only(every, 'compact-window-large').fixes[0], { scope: 'project', inPlace: true, ops: [{ op: 'unset', key: 'autoCompactWindow' }] })
  every.version = '2.1.333'
  assert.ok(!ids(every).includes('compact-window-large'), 'before 2.1.334 the default was larger still')
})

test('the large-window finding follows the variable over the files, and skips what cannot apply', () => {
  const env = at354({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1M' } })
  env.settings.user.env = { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1M' }
  assert.deepEqual(only(env, 'compact-window-large').fixes, [{ scope: 'user', inPlace: true, ops: [{ op: 'unset', key: 'env.CLAUDE_CODE_AUTO_COMPACT_WINDOW' }] }])
  env.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = '300k'
  env.settings.user.modelSettings = { 'claude-opus-5-6': { autoCompactWindow: 1000000 } }
  assert.ok(!ids(env).includes('compact-window-large'), 'the variable already holds the session to 300K')
  const s = at354()
  // A 200K model is capped at its own window; a cloud id with dots has no key a fix could name; managed settings are not ours.
  s.settings.user.modelSettings = { 'claude-sonnet-4-6': { autoCompactWindow: 1000000 } }
  assert.ok(!ids(s).includes('compact-window-large'))
  s.settings.user.modelSettings = { 'us.anthropic.claude-opus-5-6': { autoCompactWindow: 1000000 } }
  assert.deepEqual(only(s, 'compact-window-large').fixes, [])
  s.settings.user = {}
  s.settings.managed = { autoCompactWindow: 1000000 }
  assert.deepEqual(only(s, 'compact-window-large').fixes, [])
  assert.ok(!ids(at354({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', CLAUDE_CODE_DISABLE_1M_CONTEXT: '1', CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1M' } })).includes('compact-window-large'))
})

test('the 400K tokendoctor used to write is Claude Code’s default now: an info with a fix that unsets it', () => {
  const s = at354()
  s.settings.user.autoCompactWindow = 400000
  const f = only(s, 'compact-window-default')
  assert.equal(f.severity, 'info')
  assert.deepEqual(f.fixes, [{ scope: 'user', inPlace: true, ops: [{ op: 'unset', key: 'autoCompactWindow' }] }])
  s.settings.user.autoCompactWindow = 300000
  assert.ok(!ids(s).some((id) => id.startsWith('compact-window')), 'a smaller window is the person’s own choice')
  s.settings.user.autoCompactWindow = 400000
  s.version = '2.1.333'
  assert.ok(!ids(s).includes('compact-window-default'))
})

test('compact window rules are skipped on versions that predate the setting', () => {
  const s = clean({ version: '2.1.200' })
  delete s.settings.user.autoCompactWindow
  assert.ok(!ids(s).includes('compact-window-unset'))
})

test('the undocumented autoCompactThreshold is an error with one unset fix per scope', () => {
  const s = clean()
  s.settings.user.autoCompactThreshold = 0.5
  s.settings.project.autoCompactThreshold = 0.5
  const f = only(s, 'compact-threshold-undocumented')
  assert.equal(f.severity, 'error')
  assert.deepEqual(f.fixes.map((x) => x.scope), ['user', 'project'])
})

test('a bare compact-window variable under 100000 is an error, a suffixed one is not', () => {
  const bad = clean()
  bad.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = '200'
  assert.equal(only(bad, 'compact-env-bare-number').severity, 'error')
  const good = clean()
  good.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = '200k'
  assert.ok(!ids(good).includes('compact-env-bare-number'))
})

test('a tiny compact window warns', () => {
  const s = clean()
  s.settings.user.autoCompactWindow = 100000
  assert.equal(only(s, 'compact-window-small').severity, 'warn')
})

test('auto-compaction turned off is reported, with a fix only for the setting', () => {
  const env = clean()
  env.env.DISABLE_AUTO_COMPACT = '1'
  assert.deepEqual(only(env, 'auto-compact-off').fixes, [])
  assert.match(only(env, 'auto-compact-off').detail, /\/compact still works by hand/)
  const setting = clean()
  setting.settings.project.autoCompactEnabled = false
  assert.deepEqual(only(setting, 'auto-compact-off').fixes, [{ scope: 'project', inPlace: true, ops: [{ op: 'unset', key: 'autoCompactEnabled' }] }])
})

test('a false autoCompactEnabled that a higher scope overrides is not reported', () => {
  const s = clean()
  s.settings.user.autoCompactEnabled = false
  s.settings.local.autoCompactEnabled = true
  assert.ok(!ids(s).includes('auto-compact-off'))
})

test('DISABLE_COMPACT counts as compaction off, and /compact goes with it', () => {
  const f = only(clean({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', DISABLE_COMPACT: '1' } }), 'auto-compact-off')
  assert.match(f.detail, /DISABLE_COMPACT/)
  assert.doesNotMatch(f.detail, /still works by hand/)
  assert.match(f.detail, /turns off \/compact/)
})

test('idle compaction turned off is reported', () => {
  const s = clean()
  s.settings.user.idleCompaction = false
  assert.equal(only(s, 'idle-compaction-off').fixes[0].ops[0].key, 'idleCompaction')
})

test('CLAUDE_CODE_DISABLE_1M_CONTEXT already holds the window, so no window warning', () => {
  const s = clean({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' } })
  delete s.settings.user.autoCompactWindow
  assert.ok(!ids(s).includes('compact-window-unset'))
})

test('CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: the point it sets, a warning below half, an error when not a percent', () => {
  const env = (v) => clean({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: v } })
  const f = only(env('75'), 'compact-pct-override')
  assert.equal(f.severity, 'info')
  assert.match(f.detail, /about 225K of the 300K window/)
  assert.equal(only(env('40'), 'compact-pct-override').severity, 'warn')
  assert.equal(only(env('abc'), 'compact-pct-override').severity, 'error')
})

test('the window behind the percentage is the one that applies: local over user', () => {
  const s = clean({ env: { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '50' } })
  s.settings.local.autoCompactWindow = 200000
  assert.match(only(s, 'compact-pct-override').detail, /about 100K of the 200K window/)
})
