import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { daysOption, optionValue, windowsOption } from '../lib/options.mjs'

test('--days is a whole number of days above zero, 30 or the fallback where absent, and anything else is refused', () => {
  assert.equal(daysOption(['--days', '7'], 30), 7)
  assert.equal(daysOption(['--json'], 30), 30)
  assert.equal(daysOption([], undefined), undefined)
  for (const bad of [['--days', 'abc'], ['--days', '0'], ['--days', '-3'], ['--days', '1.5'], ['--days', ''], ['--days'], ['--days', '--json']]) {
    assert.throws(() => daysOption(bad, 30), /--days/, bad.join(' '))
  }
})

test('--window is a list of whole token counts, with k as thousands', () => {
  assert.deepEqual(windowsOption([], '200000,400k'), [200000, 400000])
  assert.deepEqual(windowsOption(['--window', '300k'], 'x'), [300000])
  for (const bad of ['abc', '0', '-1', '1.5', '200000,', '']) assert.throws(() => windowsOption(['--window', bad], '1'), /--window/, bad)
})

test('optionValue reads the word after a flag and refuses a flag with none', () => {
  assert.equal(optionValue(['--project', '/p'], '--project'), '/p')
  assert.equal(optionValue([], '--project'), undefined)
  assert.throws(() => optionValue(['--project'], '--project'), /needs a value/)
})

test('the reports refuse a mistyped period or window and, with nothing to replay, print no NaN', () => {
  const dir = mkdtempSync(join(tmpdir(), 'td-opts-'))
  const env = { ...process.env, CLAUDE_CONFIG_DIR: dir }
  const run = (name, ...args) => spawnSync(process.execPath, [new URL(`../bin/${name}`, import.meta.url).pathname, ...args], { env, encoding: 'utf8' })
  try {
    for (const name of ['tokendoctor-sessions', 'tokendoctor-replay']) {
      for (const bad of ['abc', '0', '-1']) assert.equal(run(name, '--days', bad).status, 2, `${name} --days ${bad}`)
      assert.equal(run(name, '--days').status, 2, `${name} --days with no value`)
    }
    assert.equal(run('tokendoctor-replay', '--window', 'abc').status, 2)
    const none = run('tokendoctor-replay')
    assert.equal(none.status, 0)
    assert.doesNotMatch(none.stdout, /NaN/)
    assert.equal(JSON.parse(run('tokendoctor-replay', '--json').stdout).windows[0].saved, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
