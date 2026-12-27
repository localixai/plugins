import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { figures } from '../lib/figures.mjs'
import { finish } from '../lib/finish.mjs'
import { switchLine } from '../lib/lines.mjs'
import { faults, makePage } from '../lib/page.mjs'
import { lastFinished } from '../lib/store.mjs'
import { opened, program, read, tryIt } from './helpers.mjs'

/** A finished search: 100 → 50 by its data, a wrong version, → 20 by its algorithm. */
function finished(t) {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) }, { idea: 'data: half of it' })
  tryIt(cwd, { 'prog.sh': program(10, 'n + n + 1') })
  tryIt(cwd, { 'prog.sh': program(20) }, { idea: 'algorithm: </script> in the name' })
  return finish({ cwd, reason: 'by hand' })
}

test('the figures are the judge’s: the gain, both sides, each try and the levels', (t) => {
  const data = figures(finished(t))
  assert.equal(data.gain.text, '5.00×')
  assert.deepEqual([data.scenarios[0].before.text, data.scenarios[0].now.text], ['100', '20'])
  assert.deepEqual(data.tries.map(({ kept, verdict }) => [kept, verdict]), [[true, 'better'], [false, 'wrong'], [true, 'better']])
  assert.equal(data.tries[0].idea, 'half of it')
  assert.deepEqual(data.levels.map(({ level, text }) => [level, text]), [['data', '2.00×'], ['algorithm', '2.50×']])
})

test('the levels follow the champion back through the line it grew from', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) }, { idea: 'data: half of it' })
  switchLine({ cwd, name: 'other' })
  tryIt(cwd, { 'prog.sh': program(25) }, { idea: 'hardware: all cores' })
  const { levels } = figures(finish({ cwd, reason: 'by hand' }))
  assert.deepEqual(levels.map(({ level, text }) => [level, text]), [['data', '2.00×'], ['hardware', '2.00×']])
})

test('a page is one file that loads nothing, with the figures inside', (t) => {
  const search = finished(t)
  const page = readFileSync(makePage(search, '<rt-words lang="fr" now="maintenant"></rt-words><h1>Cinq fois moins</h1><rt-gain></rt-gain>'), 'utf8')
  assert.match(page, /<html lang="fr">/)
  assert.match(page, /<title>Cinq fois moins<\/title>/)
  assert.match(page, /default-src 'none'/)
  const [, json] = /id="rethink-data">([^]*?)<\/script>/.exec(page)
  assert.equal(JSON.parse(json).tries[2].idea, '</script> in the name')
})

test('where no script runs the figures are in the page all the same', (t) => {
  const body = '<h1>x</h1><rt-gain></rt-gain><rt-scenarios></rt-scenarios><rt-tries><p n="1">Half</p></rt-tries><figure id="idea"></figure><script>scene("idea", {})</script>'
  const page = readFileSync(makePage(finished(t), body), 'utf8').split('<main>')[1].replace(/<script>[^]*?<\/script>/g, '')
  for (const part of ['aria-label="5.00×"', 'before 100', 'now 20', '<span>Half</span>', 'open the file in a browser']) assert.ok(page.includes(part), part)
})

test('what would mislead or break is refused in words', (t) => {
  const data = figures(finished(t))
  const page = (rest) => faults(`<h1>x</h1>${rest}`, data).join('\n')
  assert.equal(page('<p>5× in all, 2.5× by the method, a 3×3 grid</p><rt-climb><p n="1">half</p></rt-climb><a href="https://a.b">more</a>'), '')
  const bad = [
    ['<p>7× as fast</p>', /7× is no figure of the judge's/],
    ['<p>5.4× as fast</p>', /5\.4× is no figure/],
    ['<rt-chart></rt-chart>', /there is no such component/],
    ['<rt-gain/>', /would swallow/],
    ['<rt-rivals></rt-rivals>', /no rival ran/],
    ['<img src="https://a.b/c.png">', /loaded from elsewhere/],
    ['<script src="x.js"></script>', /loaded from elsewhere/],
    ['<script>scene(</script>', /does not parse/],
    ['<style>@import "x.css"</style>', /stand alone/],
    ['<body>', /only what goes inside/],
    ['<h1>two</h1>', /one <h1>/],
  ]
  for (const [body, message] of bad) assert.match(page(body), message)
})

test('what a gain is paid with is on the page and may be said', (t) => {
  const paid = (size) => `echo "size: ${size}"\n`
  const cwd = opened(t, { limits: { size: { atMostTimes: 9 } } }, { 'prog.sh': program(100, 'n * n', paid(10)) })
  tryIt(cwd, { 'prog.sh': program(20, 'n * n', paid(30)) })
  const data = figures(finish({ cwd, reason: 'by hand' }))
  assert.equal(data.costs.find(({ measure }) => measure === 'size').text, '3.00×')
  assert.deepEqual(faults('<h1>x</h1><p>3× the size</p><rt-costs></rt-costs>', data), [])
})

test('a search that proved nothing has no gain to show', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(130) })
  const data = figures(finish({ cwd, reason: 'by hand' }))
  assert.match(faults('<h1>x</h1><rt-gain></rt-gain>', data).join(), /no version was proven better/)
  assert.deepEqual(faults('<h1>x</h1><rt-tries></rt-tries>', data), [])
})

test('the command makes the page of the last finished search and opens it', (t) => {
  const cwd = opened(t)
  const command = (open, ...args) => spawnSync('node', [fileURLToPath(new URL('../scripts/rethink.mjs', import.meta.url)), ...args], { cwd, encoding: 'utf8', env: { ...process.env, RETHINK_ANYTHING_OPEN: open } })
  writeFileSync(join(cwd, 'draft.html'), '<h1>Cheaper</h1>')
  assert.match(command('true', 'page', 'draft.html').stderr, /no search has been finished here/)
  tryIt(cwd, { 'prog.sh': program(50) })
  finish({ cwd, reason: 'by hand' })
  assert.match(command('true', 'page', 'draft.html').stdout, /The page is open in the browser/)
  assert.match(command('false', 'page', 'draft.html').stdout, /no browser to open here/)
  assert.ok(existsSync(lastFinished(cwd).paths.page))
  assert.equal(read(cwd, 'prog.sh'), program(50))
})
