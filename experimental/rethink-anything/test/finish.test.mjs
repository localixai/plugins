import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { finish } from '../lib/finish.mjs'
import { git } from '../lib/git.mjs'
import { switchLine } from '../lib/lines.mjs'
import { report } from '../lib/report.mjs'
import { metered } from '../lib/run.mjs'
import { note, openSearch } from '../lib/store.mjs'
import { startText } from '../lib/text.mjs'
import { begin, opened, program, project, read, tryIt } from './helpers.mjs'

test('the champion meets the original once more and stays in the working tree, uncommitted', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(25) })
  note(openSearch(cwd), { kind: 'learned', fact: 'squares are cheap' })
  const search = finish({ cwd, reason: 'by hand' })
  const text = report(search)
  assert.match(text, /\*\*4\.00× better than the original\*\*/)
  assert.match(text, /- squares are cheap/)
  if (metered) assert.match(text, /Against the original it takes .*× its memory and [\d.]+× its cpu\./)
  assert.equal(read(cwd, 'prog.sh'), program(25))
  assert.equal(openSearch(cwd), null)
  assert.equal(git(cwd, ['status', '--porcelain', '--', 'prog.sh']).slice(0, 2), '??')
  assert.equal(existsSync(search.paths.work), false)
})

test('a search that found nothing says so', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(130) })
  assert.match(report(finish({ cwd, reason: 'by hand' })), /No version was proven better/)
})

test('rivals run on the same inputs, before and after, and one that is missing is named', (t) => {
  const cwd = project(t, {
    rivals: [
      { name: 'known tool', run: 'sh rival.sh {seed} {scenario}' },
      { name: 'sloppy tool', run: 'echo about 7; echo "cost: 10"' },
      { name: 'absent tool', run: 'no-such-tool-anywhere' },
    ],
  }, { 'rival.sh': `[ "$2" = square ] || exit 9\n${program(40)}` })
  const opening = startText(begin(t, cwd))
  assert.match(opening, /Rival known tool: 2\.50× the original$/m)
  assert.match(opening, /Rival sloppy tool: 10\.0× the original \(its answers differ/)
  assert.match(opening, /Rival absent tool did not run and is left out/)
  tryIt(cwd, { 'prog.sh': program(20) })
  const text = report(finish({ cwd, reason: 'by hand' }))
  assert.match(text, /\| Scenario \| Original, cost \| Now, cost \| Gain \| known tool \| sloppy tool \|/)
  assert.match(text, /\| square \| 100 \| 20 \| 5\.00× \| 40 \| 10 \|/)
  assert.match(text, /\| \*\*this version\*\* \| 5\.00× \|/)
  assert.match(text, /\| known tool \| 2\.50× \|/)
  assert.match(text, /\| sloppy tool \(answers differ\) \| 10\.0× \|/)
  assert.match(text, /absent tool did not run here/)
})

test('the best known is the bar: the report opens with where the result stands to it', (t) => {
  const against = (cost) => {
    const cwd = project(t, { rivals: [{ name: 'field', run: 'sh rival.sh {seed}' }] }, { 'rival.sh': program(cost) })
    begin(t, cwd)
    tryIt(cwd, { 'prog.sh': program(20) })
    return report(finish({ cwd, reason: 'by hand' }))
  }
  assert.match(against(40), /\*\*Above every rival that ran:\*\* field \(2\.00×/)
  assert.match(against(20), /\*\*Not proven above the best known:\*\* field \(1\.000×/)
  assert.match(against(5), /\*\*Below the best known:\*\* field \(0\.250×[^\n]*\)\. Take that one/)
  const alone = opened(t)
  tryIt(alone, { 'prog.sh': program(20) })
  assert.match(report(finish({ cwd: alone, reason: 'by hand' })), /No best known solution was there to compare with/)
})

test('other lines stay in git, and the report says how to see them', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  switchLine({ cwd, name: 'other' })
  tryIt(cwd, { 'prog.sh': program(80) })
  const text = report(finish({ cwd, reason: 'by hand' }))
  const source = /git restore --source=(\S+) -- \./.exec(text)[1]
  assert.equal(git(cwd, ['show', `${source}:prog.sh`]), program(80))
})

test('a version that only had to come inside the limits is reported as that', (t) => {
  const loss = (value) => `echo "loss: ${value}"\n`
  const cwd = opened(t, { limits: { loss: { atMost: 5 } } }, { 'prog.sh': program(100, 'n * n', loss(9)) })
  tryIt(cwd, { 'prog.sh': program(200, 'n * n', loss(2)) })
  assert.match(report(finish({ cwd, reason: 'by hand' })), /\*\*Inside the limits, which the original was not\*\*, at a score 0\.500× the original's/)
})
