import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { FIELDS, normalize } from '../lib/config.mjs'
import { switchLine } from '../lib/lines.mjs'
import { journal, note, openSearch, studyPath } from '../lib/store.mjs'
import { brief } from '../lib/text.mjs'
import { opened, program, project, tryIt } from './helpers.mjs'

const command = (cwd, ...args) => spawnSync('node', [fileURLToPath(new URL('../scripts/rethink.mjs', import.meta.url)), ...args], { cwd, encoding: 'utf8' })

test('the brief holds what a session that remembers nothing needs', (t) => {
  const cwd = opened(t)
  for (const cost of [110, 120, 130]) tryIt(cwd, { 'prog.sh': program(cost) })
  note(openSearch(cwd), { kind: 'learned', fact: 'the loop is not the cost' })
  switchLine({ cwd, name: 'other' })
  const search = openSearch(cwd)
  writeFileSync(studyPath(cwd), '# study\n')
  const text = brief(search)
  assert.equal(journal(search).filter((entry) => entry.kind === 'try').length, 3)
  assert.match(text, /3 in a row without a gain/)
  assert.match(text, /This working tree is on line other, which has no version yet/)
  assert.match(text, /question: compute less/)
  assert.doesNotMatch(text, /^ {2}algorithm:/m)
  assert.match(text, /the loop is not the cost/)
  assert.match(text, /The study of this system: .*study\.md/)
  assert.match(text, /one `builder` subagent each/)
})

test('the command: a study has a place, a mistake is told in words', (t) => {
  const cwd = project(t)
  assert.match(command(cwd, 'study').stdout, /There is no study of this system yet/)
  writeFileSync(join(cwd, 'draft.md'), 'It waits for the disk.\n')
  assert.match(command(cwd, 'study', 'draft.md').stdout, /The study is kept/)
  assert.match(command(cwd, 'study').stdout, /The study from \d{4}-\d\d-\d\d[^]*It waits for the disk/)
  assert.match(command(cwd, 'try', 'algorithm: x').stderr, /no search is open here/)
  assert.equal(command(cwd, 'toString').status, 2)
  assert.match(command(cwd).stderr, /try \[--simpler\]/)
})

test('a definition with a field nobody reads is refused', () => {
  const good = { goal: 'g', scenarios: [{ name: 'a', run: 'x' }] }
  assert.equal(normalize(good).score.name, 'time')
  const bad = [
    [{ limit: {} }, /no field limit/],
    [{ limits: { memory: { max: 3 } } }, /limits\.memory has no field max/],
    [{ limits: { memory: {} } }, /needs one of/],
    [{ score: { line: 'time', better: 'lower' } }, /measured by the judge itself/],
    [{ score: { line: 'bytes' } }, /better must be/],
    [{ rounds: [5, 5] }, /growing list/],
    [{ scenarios: [{ name: 'a', run: 'x' }, { name: 'a', run: 'y' }] }, /two scenarios are named a/],
    [{ protect: ['../up'] }, /inside the repository/],
    [{ answer: 'close' }, /answer must be/],
  ]
  for (const [change, message] of bad) assert.throws(() => normalize({ ...good, ...change }), message)
})

test('the documents name every field and give the figures of the reports', () => {
  const text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  const definition = text('docs/definition.md')
  for (const field of FIELDS) assert.ok(definition.includes(`\`${field}`) || definition.includes(`"${field}"`), `docs/definition.md does not name ${field}`)
  const readme = text('README.md')
  for (const example of ['model', 'backend', 'compiler', 'engine', 'codec']) {
    const [, gain] = /^\*\*([\d.]+×)/m.exec(text(`examples/${example}/REPORT.md`))
    assert.ok(readme.includes(`**${gain}**`), `README.md does not give ${example}'s ${gain}`)
  }
})
