import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareVersions, mainModel, modelFamily, parseModel, ruleIds, runRules } from '../lib/rules.mjs'
import { clean, ids, only } from './rules-fixture.mjs'

test('a tuned configuration produces no findings', () => {
  assert.deepEqual(runRules(clean()), [])
})

test('compare versions numerically', () => {
  assert.ok(compareVersions('2.1.310', '2.1.99') > 0)
  assert.ok(compareVersions('2.1.251', '2.1.251') === 0)
  assert.ok(compareVersions('2.0.9', '2.1.0') < 0)
})

test('model family is read from aliases and full ids', () => {
  assert.equal(modelFamily('claude-opus-5-5'), 'opus')
  assert.equal(modelFamily('sonnet[1m]'), 'sonnet')
  assert.equal(modelFamily('something-else'), null)
})

test('a model name reads as family and version; aliases resolve per provider', () => {
  assert.deepEqual(parseModel('claude-opus-4-7[1m]'), { family: 'opus', version: 407, oneM: true })
  assert.deepEqual(parseModel('claude-sonnet-4-20250514'), { family: 'sonnet', version: 400, oneM: false })
  assert.equal(parseModel('sonnet').version, 506)
  assert.equal(parseModel('haiku').version, 505)
  assert.equal(parseModel('haiku', { CLAUDE_CODE_USE_BEDROCK: '1' }).version, 405)
  assert.equal(parseModel('best').family, 'opus')
  assert.equal(parseModel('opus', { ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-4-8' }).version, 408)
  assert.equal(parseModel('claude-3-5-sonnet-20241022').version, null)
  assert.equal(parseModel('gpt-x'), null)
})

test('ANTHROPIC_DEFAULT_MODEL is the main model only when nothing else picks one', () => {
  const s = clean({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', ANTHROPIC_DEFAULT_MODEL: 'claude-opus-5-5' } })
  assert.ok(!ids(s).includes('main-model-expensive'))
  delete s.settings.user.model
  assert.ok(ids(s).includes('main-model-expensive'))
})

test('ANTHROPIC_DEFAULT_MODEL values Claude Code ignores do not count as the main model', () => {
  for (const v of ['opusplan', 'haiku', 'default', 'inherit']) {
    const s = clean({ env: { ANTHROPIC_DEFAULT_MODEL: v } })
    delete s.settings.user.model
    assert.equal(mainModel(s), null, v)
  }
  assert.ok(!ids(clean({ env: { ANTHROPIC_DEFAULT_MODEL: 'opusplan' }, settings: { user: { autoCompactWindow: 300000, statusLine: {} }, project: {}, local: {} } })).includes('opusplan-cache'))
})

test('settings precedence is managed, local, project, user; the user file no longer wins', () => {
  const s = clean()
  s.settings.user.advisorModel = 'sonnet'
  s.settings.local.advisorModel = 'opus'
  s.settings.user.model = 'opus'
  assert.ok(!ids(s).includes('advisor-inactive'), 'the local opus advisor applies, which suits an opus main model')
  s.settings.managed = { advisorModel: 'haiku' }
  assert.match(only(s, 'advisor-inactive').detail, /advisor haiku/)
  const local = clean()
  local.settings.local.model = 'claude-opus-5-5'
  assert.equal(mainModel(local), 'claude-opus-5-5')
})

test('managed settings are read by the rules but never given a fix', () => {
  const s = clean()
  s.settings.managed = { autoCompactThreshold: 0.5 }
  const f = only(s, 'compact-threshold-undocumented')
  assert.match(f.detail, /managed/)
  assert.deepEqual(f.fixes, [])
})

test('a snapshot without a managed scope reads as having none', () => {
  const s = clean()
  delete s.settings.managed
  assert.deepEqual(runRules(s), [])
})

test('findings are ordered errors, warnings, info and every rule has a unique id', () => {
  const s = clean({ unreadable: ['x'], lockfiles: [{ name: 'bun.lock', bytes: 9e5 }] })
  s.settings.user.autoCompactThreshold = 0.5
  s.settings.user.autoCompactWindow = 100000
  const sev = runRules(s).map((f) => f.severity)
  assert.deepEqual(sev, [...sev].sort((a, b) => ({ error: 0, warn: 1, info: 2 })[a] - ({ error: 0, warn: 1, info: 2 })[b]))
  assert.equal(new Set(ruleIds).size, ruleIds.length)
})

test('every finding carries a documentation link', () => {
  const s = clean({ unreadable: ['x'], lockfiles: [{ name: 'bun.lock', bytes: 9e5 }], heavyDirs: [{ name: 'dist', path: 'dist', bytes: 2e8 }] })
  s.settings.user.autoCompactThreshold = 1
  s.env.DISABLE_PROMPT_CACHING = '1'
  s.env.CLAUDE_CODE_EFFORT_LEVEL = 'max'
  s.env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS = '1'
  s.env.CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS = '60000'
  s.settings.user.promptCacheTtl = '5m'
  for (const f of runRules(s)) assert.match(f.doc, /^https:\/\//, f.id)
})

test('every fix of a value found in one scope is marked in place', () => {
  const s = clean()
  s.settings.user.effortLevel = 'max'
  s.settings.project.autoCompactEnabled = false
  s.settings.local.idleCompaction = false
  s.settings.user.hooks = { PreToolUse: [{ hooks: [] }] }
  for (const id of ['effort-max-in-settings', 'auto-compact-off', 'idle-compaction-off', 'every-tool-hooks']) {
    assert.ok(only(s, id).fixes.every((x) => x.inPlace === true), id)
  }
  delete s.settings.user.autoCompactWindow
  assert.equal(only(s, 'compact-window-unset').fixes[0].inPlace, undefined)
})
