import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseValue, TUNABLES, tunableOps } from '../lib/tunables.mjs'

test('values are checked per key and env values are written as strings', () => {
  assert.deepEqual(tunableOps('autoCompactWindow', 400000), [{ op: 'set', key: 'autoCompactWindow', value: 400000 }])
  assert.throws(() => tunableOps('autoCompactWindow', 50), /not a valid value/)
  assert.throws(() => tunableOps('effortLevel', 'max'), /not a valid value/)
  assert.deepEqual(tunableOps('env.MAX_MCP_OUTPUT_TOKENS', 25000), [{ op: 'set', key: 'env.MAX_MCP_OUTPUT_TOKENS', value: '25000' }])
  assert.deepEqual(tunableOps('idleCompaction', undefined), [{ op: 'unset', key: 'idleCompaction' }])
})

test('tokendoctor\'s own options are written under the id of the copy in use', () => {
  const id = 'tokendoctor@localix-lab'
  assert.deepEqual(tunableOps('tokendoctor.slide', true, { id }), [{ op: 'set', key: `pluginConfigs.${id}.options.slide`, value: true }])
  assert.deepEqual(tunableOps('tokendoctor.slideTo', 25, { id }), [{ op: 'set', key: `pluginConfigs.${id}.options.slideTo`, value: 25 }])
  assert.throws(() => tunableOps('tokendoctor.slideTo', 95, { id }), /not a valid value/)
  assert.deepEqual(tunableOps('tokendoctor.slide', undefined, { id }), [{ op: 'unset', key: `pluginConfigs.${id}.options.slide` }])
})

test('hooks, permissions and unknown keys are refused', () => {
  for (const key of ['hooks', 'permissions', 'permissions.allow', 'env.ANTHROPIC_API_KEY', 'apiKeyHelper']) {
    assert.throws(() => tunableOps(key, 'x'), /not a setting tokendoctor changes/)
  }
  assert.ok(!Object.keys(TUNABLES).some((k) => /hook|permission|apiKey|allow/i.test(k)))
})

test('parseValue reads JSON and keeps plain text', () => {
  assert.equal(parseValue('true'), true)
  assert.equal(parseValue('400000'), 400000)
  assert.equal(parseValue('sonnet'), 'sonnet')
})

test('tokendoctor-set dry-runs, then writes with a backup into a sandbox config', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokendoctor-set-'))
  try {
    const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'tokendoctor-set')
    const run = (...a) => spawnSync(process.execPath, [bin, ...a], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, CLAUDE_CONFIG_DIR: dir } })
    const dry = run('promptSuggestionEnabled', 'false')
    assert.equal(dry.status, 0, dry.stderr)
    assert.match(dry.stdout, /Dry run/)
    assert.equal(run('promptSuggestionEnabled', 'false', '--write').status, 0)
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')), { promptSuggestionEnabled: false })
    const w = run('autoCompactWindow', '400000', '--write')
    assert.match(w.stdout, /backup: .*\.bak/)
    assert.equal(run('hooks', '{}', '--write').status, 2)
    assert.equal(JSON.parse(run('--list', '--json').stdout).length, Object.keys(TUNABLES).length)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('values follow the docs: the advisor takes fable, opus, sonnet or an id; output and window ranges are clamped ranges', () => {
  for (const v of ['opus', 'sonnet', 'fable', 'claude-opus-5-5']) assert.equal(tunableOps('advisorModel', v)[0].value, v)
  for (const v of ['haiku', 'best', 'opusplan', 'default', 'opus[1m]']) assert.throws(() => tunableOps('advisorModel', v), /not a valid value/, v)
  for (const v of ['default', 'opusplan']) assert.throws(() => tunableOps('env.CLAUDE_CODE_SUBAGENT_MODEL', v), /not a valid value/, v)
  assert.equal(tunableOps('env.CLAUDE_CODE_SUBAGENT_MODEL', 'inherit')[0].value, 'inherit')
  assert.throws(() => tunableOps('model', 'haiku[1m]'), /not a valid value/)
  assert.throws(() => tunableOps('bashOutputMaxChars', 150000), /not a valid value/)
  assert.throws(() => tunableOps('bashOutputMaxChars', 2000), /not a valid value/)
  assert.equal(tunableOps('bashOutputMaxChars', 128000)[0].value, 128000)
  for (const v of ['200', '5k', '400k', '2000000']) assert.throws(() => tunableOps('env.CLAUDE_CODE_AUTO_COMPACT_WINDOW', v), /not a valid value/, v)
  assert.equal(tunableOps('env.CLAUDE_CODE_AUTO_COMPACT_WINDOW', 400000)[0].value, '400000')
})
