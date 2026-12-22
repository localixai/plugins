import assert from 'node:assert/strict'
import { test } from 'node:test'
import { all, change, complete, every, explain, NAMES, overview, parse, readable, resolve, undoList, unknown, value } from '../lib/console.mjs'
import { TUNABLES } from '../lib/tunables.mjs'

const findings = [
  { id: 'subagents-on-top-model', severity: 'warn', title: 'Subagents run on Opus', fixes: [{ scope: 'user', ops: [{ op: 'set', key: 'env.CLAUDE_CODE_SUBAGENT_MODEL', value: 'sonnet' }] }] },
  { id: 'main-model-expensive', severity: 'info', title: 'The default model is opus' },
]

test('explaining the window names the models that keep their own', () => {
  const own = { modelSettings: { 'claude-opus-5-6': { autoCompactWindow: 1000000 }, 'claude-fable-5-2': { autoCompactWindow: 600000 }, 'claude-sonnet-5-6': { autoCompactWindow: 'auto' } } }
  assert.match(explain(resolve('window'), own, [], 967000), /but: claude-opus-5-6 \(1M\), claude-fable-5-2 \(600K\) keep their own window/)
  assert.doesNotMatch(explain(resolve('window'), {}, [], 367000), /but:/)
  assert.doesNotMatch(explain(resolve('slide'), own, []), /but:/)
})

test('every tunable setting is reachable by one name, short where it has one', () => {
  const keys = every().map(e => e.key)
  assert.deepEqual([...keys].sort(), Object.keys(TUNABLES).sort())
  assert.equal(resolve('window').key, 'autoCompactWindow')
  assert.equal(resolve('autoCompactWindow').name, 'window')
  assert.equal(resolve('outputStyle').name, 'output-style')
  assert.ok(every().every(e => NAMES[e.name]), 'every setting has a short name')
  assert.equal(resolve('nope'), null)
})

test('what the person types becomes an action', () => {
  assert.equal(parse('').action, 'overview')
  assert.equal(parse('help').action, 'overview')
  assert.equal(parse('settings').action, 'overview')
  assert.deepEqual(parse('undo 2'), { action: 'undo', n: '2' })
  assert.equal(parse('all').action, 'all')
  assert.deepEqual(parse('fix'), { action: 'fix', id: undefined, scope: undefined })
  assert.deepEqual(parse('fix subagents-on-top-model --project'), { action: 'fix', id: 'subagents-on-top-model', scope: 'project' })
  assert.equal(parse('window').action, 'explain')
  const set = parse('window 400k --local')
  assert.equal(set.action, 'set')
  assert.equal(set.value, 400000)
  assert.equal(set.scope, 'local')
  assert.equal(parse('slide reset').value, undefined)
  assert.equal(parse('windw 1').action, 'unknown')
})

test('values are read as the setting takes them', () => {
  assert.equal(value('tokendoctor.slide', 'on'), true)
  assert.equal(value('alwaysThinkingEnabled', 'off'), false)
  assert.equal(value('autoCompactWindow', '1m'), 1000000)
  assert.equal(value('autoCompactWindow', '400000'), 400000)
  assert.equal(value('promptCacheTtl', '1h'), '1h')
  assert.equal(value('promptCacheTtl', '5m'), '5m')
  assert.equal(value('env.CLAUDE_CODE_AUTO_COMPACT_WINDOW', '400k'), 400000)
  assert.equal(value('model', 'sonnet'), 'sonnet')
  assert.equal(value('skillListingBudgetFraction', '0.05'), 0.05)
  // An env value is kept as text.
  assert.deepEqual(change(resolve('mcp-output'), value('env.MAX_MCP_OUTPUT_TOKENS', '25k')), { value: '25000' })
})

test('a bad value says what would do; a good one, or none, is the value to write', () => {
  assert.match(change(resolve('window'), 5).error, /not a valid value for window\. Try: 200k, 400k, 600k, 1m \(100k to 1m\)/)
  assert.match(change(resolve('cache'), '2h').error, /Try: 5m, 1h/)
  assert.deepEqual(change(resolve('slide'), true), { value: true })
  assert.deepEqual(change(resolve('slide'), undefined), { value: undefined })
})

test('the overview shows seven settings, how to change them and the fixes the audit has', () => {
  // The slide was turned on in Claude Code's own dialog, under the id the plugin is installed by.
  const merged = readable({ promptCacheTtl: '1h', pluginConfigs: { 'tokendoctor@localix-lab': { options: { slide: true } } } }, 'tokendoctor@localix-lab')
  const text = overview(merged, findings, 367000)
  assert.match(text, /window\s+default, compacts at 367K/)
  assert.match(text, /slide\s+on/)
  assert.match(text, /keepalive\s+off/)
  assert.match(text, /cache\s+1h/)
  assert.match(text, /effort\s+default .*\(next session\)/)
  assert.match(text, new RegExp(`${every().length - 7} more: /tokendoctor all`))
  assert.match(text, /\/tokendoctor fix subagents-on-top-model\s+Subagents run on Opus/)
  assert.doesNotMatch(text, /main-model-expensive/)
  assert.ok(all({}).startsWith('every setting it changes'))
  assert.match(all({}), /no-git-instructions\s{2,}default/)
})

test('explaining one setting names its values, when it applies and the audit’s fix for it', () => {
  const text = explain(resolve('subagents'), { env: { CLAUDE_CODE_SUBAGENT_MODEL: 'opus' } }, findings)
  assert.match(text, /^subagents \(env\.CLAUDE_CODE_SUBAGENT_MODEL\): model for subagents/)
  assert.match(text, /now: opus/)
  assert.match(text, /values: sonnet, haiku, opus; a model alias or a claude-… id; reset for the default/)
  assert.match(text, /applies: from the next session/)
  assert.match(text, /audit: Subagents run on Opus → \/tokendoctor fix subagents-on-top-model/)
  assert.match(text, /change: \/tokendoctor subagents sonnet/)
})

test('typeahead: names, then values, then fix ids and scope flags', () => {
  const at = (text) => {
    const start = text.lastIndexOf(' ') + 1
    return complete(text, start, text.slice(start), findings).map(r => r.text)
  }
  assert.deepEqual(at('/tokendoctor sl'), ['slide', 'slide-to'])
  assert.ok(at('/tokendoctor w').includes('window'))
  assert.deepEqual(at('/tokendoctor window 4'), ['400k'])
  assert.deepEqual(at('/tokendoctor slide o'), ['on', 'off'])
  assert.deepEqual(at('/tokendoctor cache r'), ['reset'])
  assert.deepEqual(at('/tokendoctor fix s'), ['subagents-on-top-model'])
  assert.deepEqual(at('/tokendoctor window 400k --p'), ['--project'])
  assert.deepEqual(at('/tokendoctor window 400k x'), [])
  assert.deepEqual(at('/other sl'), [])
})

test('an unknown name points at the near ones', () => {
  assert.match(unknown('slid'), /Did you mean slide, slide-to\?/)
  assert.match(unknown('zzz'), /No setting "zzz"\. \/tokendoctor all lists them\./)
})

test('a model is an alias or a model id, never any word', () => {
  assert.equal(change(resolve('advisor'), 'opus').value, 'opus')
  assert.equal(change(resolve('model'), 'claude-sonnet-5-5').value, 'claude-sonnet-5-5')
  assert.equal(change(resolve('model'), 'opus[1m]').value, 'opus[1m]')
  assert.match(change(resolve('advisor'), 'model').error, /not a valid value for advisor\. Try: opus, sonnet/)
  assert.match(change(resolve('advisor'), 'off').error, /not a valid value/)
})

test('the undo list names each change by its short name, newest first', () => {
  const text = undoList([
    { at: '2026-11-01T02:32:04Z', path: '/h/settings.json', scope: 'user', changes: [{ key: 'advisorModel', before: 'off' }], backup: null },
    { at: '2026-11-01T02:27:15Z', path: '/h/settings.json', scope: 'user', changes: [{ key: 'pluginConfigs.tokendoctor@localix-lab.options.slide', after: true }], backup: null },
  ])
  assert.match(text, / 1 .* user\s+advisor: off → default/)
  assert.match(text, / 2 .* user\s+slide: default → on/)
  assert.match(text, /\/tokendoctor undo <number> puts that one back/)
  assert.equal(undoList([]), 'No changes made by tokendoctor yet.')
})

test('a change one fix made in two files is one line of the undo list', () => {
  const parts = [
    { at: 'x', path: '/h/tokendoctor-statusline.sh', scope: 'user', kind: 'file', action: 'wrote', changes: [], backup: null },
    { at: 'x', path: '/h/settings.json', scope: 'user', changes: [{ key: 'statusLine', after: 'on' }], backup: null },
  ]
  const text = undoList([{ at: '2026-11-01T02:32:04Z', scope: 'user', kind: 'group', parts, changes: [] }])
  assert.match(text, / 1 .* user\s+wrote tokendoctor-statusline\.sh; statusLine: default → /)
})

test('the undo list names deny rules added, hook groups dropped and files written', () => {
  const text = undoList([
    { at: '2026-11-01T02:32:04Z', path: '/p/.claude/settings.json', scope: 'project', changes: [{ key: 'permissions.deny', added: ['Read(./bun.lock)'] }], backup: null },
    { at: '2026-11-01T02:31:04Z', path: '/h/settings.json', scope: 'user', changes: [{ key: 'hooks.PreToolUse', dropped: [{ index: 0, group: { matcher: '*' } }] }], backup: null },
    { at: '2026-11-01T02:30:04Z', path: '/h/agents/Explore.md', scope: 'user', kind: 'file', action: 'wrote', changes: [], backup: null },
  ])
  assert.match(text, / 1 .* project\s+permissions\.deny: \+ Read\(\.\/bun\.lock\)/)
  assert.match(text, / 2 .* user\s+hooks\.PreToolUse: 1 hook group\(s\) removed/)
  assert.match(text, / 3 .* user\s+wrote Explore\.md/)
})
