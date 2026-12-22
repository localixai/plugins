import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { applyOps } from '../lib/apply.mjs'
import { copyToRestore, optionOps, ownOptions, personsCopies, pluginId } from '../lib/own-options.mjs'

const LAB = 'tokendoctor@localix-lab'
const OLD = 'tokendoctor@tokendoctor'
const ORG = 'tokendoctor@tokendoctor-org'

test('the id is read from where the copy runs, else from what is enabled', () => {
  assert.equal(pluginId('/h/.claude/plugins/cache/localix-lab/tokendoctor/0.8.0'), LAB)
  assert.equal(pluginId('/h/.claude/plugins/cache/tokendoctor/tokendoctor/0.8.0/'), OLD, 'installed before the marketplace was renamed')
  assert.equal(pluginId('C:\\Users\\a\\.claude\\plugins\\cache\\localix-lab\\tokendoctor\\0.8.0'), LAB)
  assert.equal(pluginId('/src/plugins/tokendoctor', { [OLD]: true, [LAB]: true, 'awake@localix-lab': true }), LAB)
  assert.equal(pluginId('/src/plugins/tokendoctor', { [OLD]: true, [LAB]: false }), OLD)
  assert.equal(pluginId('/src/plugins/tokendoctor'), 'tokendoctor@inline', '--plugin-dir')
  assert.equal(pluginId('/Library/Application Support/ClaudeCode/tokendoctor-org/tokendoctor', { [LAB]: false, [ORG]: true }), ORG)
})

test('options count under every id, the copy’s own over the others and the old name last', () => {
  const at = (configs) => ({ pluginConfigs: Object.fromEntries(Object.entries(configs).map(([id, options]) => [id, { options }])) })
  assert.deepEqual(ownOptions(at({ [LAB]: { keepalive: true } }), LAB), { keepalive: true }, 'set in Claude Code’s own dialog')
  assert.deepEqual(ownOptions(at({ [OLD]: { slide: true, slideTo: 40 } }), LAB), { slide: true, slideTo: 40 }, 'written by 0.8.0 and older')
  assert.deepEqual(ownOptions(at({ [LAB]: { slide: false }, [OLD]: { slide: true, slideTo: 40 } }), LAB), { slide: false, slideTo: 40 })
  assert.deepEqual(ownOptions(at({ [ORG]: { slide: false }, [LAB]: { slide: true } }), ORG), { slide: false })
  assert.deepEqual(ownOptions(at({ 'awake@localix-lab': { slide: true } }), LAB), {})
  assert.deepEqual(ownOptions(undefined, LAB), {})
})

test('a reset takes the option out under every id, or the old value would come back', () => {
  const settings = { pluginConfigs: { [OLD]: { options: { slide: true } }, [LAB]: { options: { slide: true, slideTo: 40 } } } }
  assert.deepEqual(optionOps(settings, LAB, 'slide', false), [{ op: 'set', key: `pluginConfigs.${LAB}.options.slide`, value: false }])
  const reset = applyOps(settings, optionOps(settings, LAB, 'slide', undefined))
  assert.deepEqual(ownOptions(reset, LAB), { slideTo: 40 })
  assert.deepEqual(optionOps({}, LAB, 'slide', undefined), [{ op: 'unset', key: `pluginConfigs.${LAB}.options.slide` }])
})

test('the machine’s own copy turns off every copy of the person’s, and gives one back', () => {
  assert.deepEqual(personsCopies({ [LAB]: true, [OLD]: false, [ORG]: true, 'awake@localix-lab': true }), [LAB])
  assert.deepEqual(personsCopies({ [LAB]: true, [OLD]: true }), [LAB, OLD])
  assert.equal(copyToRestore({ [LAB]: false, [OLD]: false, [ORG]: true }), LAB)
  assert.equal(copyToRestore({ [OLD]: false }), OLD)
  assert.equal(copyToRestore({ [LAB]: true }), null)
})

test('tokendoctor-set writes where Claude Code’s dialog does, and its reset clears the old name too', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokendoctor-own-'))
  try {
    const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'tokendoctor-set')
    const file = join(dir, 'config', 'settings.json')
    mkdirSync(dirname(file))
    writeFileSync(file, JSON.stringify({ enabledPlugins: { [LAB]: true }, pluginConfigs: { [OLD]: { options: { slide: true } } } }))
    const run = (...a) => spawnSync(process.execPath, [bin, ...a, '--project', dir, '--write'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, CLAUDE_CONFIG_DIR: join(dir, 'config') } })
    assert.equal(run('tokendoctor.slideTo', '40').status, 0)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).pluginConfigs[LAB].options, { slideTo: 40 })
    assert.equal(run('tokendoctor.slide', '--unset').status, 0)
    assert.deepEqual(ownOptions(JSON.parse(readFileSync(file, 'utf8')), LAB), { slideTo: 40 })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
