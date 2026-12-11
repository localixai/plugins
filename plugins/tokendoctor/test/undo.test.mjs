// Undo where the disk moved since the change: links at a settings path, a backup gone, and the
// changes one fix makes in two files, which go back together (T7).
import assert from 'node:assert/strict'
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { describeEntry, describePlan, journalPath, planFix, planUndo, readJournal, writePlan, writePlans } from '../lib/apply.mjs'

let dir
let project
let config
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tokendoctor-undo-'))
  project = join(dir, 'project')
  mkdirSync(project)
  config = process.env.CLAUDE_CONFIG_DIR = join(dir, 'config')
  mkdirSync(config)
})
afterEach(() => {
  delete process.env.CLAUDE_CONFIG_DIR
  rmSync(dir, { recursive: true, force: true })
})

// The status line fix as the rule gives it: the script, then the setting that runs it.
const STATUS_LINE = () => [
  { scope: 'user', script: 'statusline.sh' },
  { scope: 'user', ops: [{ op: 'set', key: 'statusLine', value: { type: 'command', command: join(config, 'tokendoctor-statusline.sh') } }] },
]

// An entry as an earlier version wrote it.
const journalOld = (entry) => {
  mkdirSync(join(config, 'tokendoctor'), { recursive: true })
  appendFileSync(journalPath(), `${JSON.stringify(entry)}\n`)
}

test('a dangling link at a settings path is named as a link, in apply and in undo, not a crash', () => {
  symlinkSync(join(dir, 'nowhere.json'), join(config, 'settings.json'))
  const plan = planFix({ scope: 'user', ops: [{ op: 'set', key: 'a', value: 1 }] }, project)
  assert.match(describePlan(plan), /settings\.json is a link to .*nowhere\.json, which does not exist; not followed/)
  assert.deepEqual(writePlan(plan), { written: false, reason: 'symlink' })
  journalOld({ at: 'x', path: join(config, 'settings.json'), scope: 'user', backup: null, changes: [{ key: 'a', after: 1 }] })
  const { plans, kept } = planUndo(readJournal()[0])
  assert.deepEqual(plans, [])
  assert.match(kept[0], /settings\.json is a link to .*nowhere\.json, which does not exist; not followed/)
})

test('undoing a change made through a linked settings file says what to put back by hand', () => {
  const target = join(dir, 'dotfiles.json')
  writeFileSync(target, JSON.stringify({ a: 1 }))
  symlinkSync(target, join(config, 'settings.json'))
  // As 0.7.0 journalled it: it wrote through the link.
  journalOld({ at: 'x', path: join(config, 'settings.json'), scope: 'user', backup: null, changes: [{ key: 'a', after: 1 }] })
  const { plans } = planUndo(readJournal()[0])
  const text = describePlan(plans[0])
  assert.match(text, new RegExp(`is a link to ${target}; not followed\\. Make this change in ${target} by hand`))
  assert.match(text, /a: 1 → unset/)
  assert.deepEqual(writePlans(plans).map((r) => r.reason), ['symlink'])
  assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')), { a: 1 })
})

test('undoing a removal whose backup was deleted keeps the path and says why', () => {
  const plan = planFix({ scope: 'project', template: 'Explore' }, project)
  writePlans([plan])
  writePlans(planUndo(readJournal()[0]).plans)
  const removal = readJournal()[0]
  assert.equal(removal.action, 'removed')
  unlinkSync(removal.backup)
  const { plans, kept } = planUndo(removal)
  assert.deepEqual(plans, [])
  assert.match(kept[0], /Explore\.md: its backup .* is gone, nothing to put back/)
})

test('the status line fix is one journal entry, and undo takes the script and the setting back together', () => {
  writePlans(STATUS_LINE().map((fix) => planFix(fix, project)))
  const journal = readJournal()
  assert.equal(journal.length, 1)
  assert.match(describeEntry(journal[0]), /wrote .*tokendoctor-statusline\.sh; statusLine: unset →/)
  writePlans(planUndo(journal[0]).plans)
  assert.ok(!existsSync(join(config, 'tokendoctor-statusline.sh')))
  assert.deepEqual(JSON.parse(readFileSync(join(config, 'settings.json'), 'utf8')), {})
})

test('when the setting changed since, the script it runs stays too', () => {
  writePlans(STATUS_LINE().map((fix) => planFix(fix, project)))
  const settings = join(config, 'settings.json')
  writeFileSync(settings, JSON.stringify({ statusLine: { type: 'command', command: 'mine.sh' } }))
  const { plans, kept } = planUndo(readJournal()[0])
  assert.deepEqual(plans, [])
  assert.ok(kept.some((k) => /statusLine: changed again since/.test(k)))
  assert.ok(kept.some((k) => /go back together/.test(k)))
  assert.ok(existsSync(join(config, 'tokendoctor-statusline.sh')))
})

test('entries 0.7.0 wrote, one per file, still undo one at a time', () => {
  for (const fix of STATUS_LINE()) writePlan(planFix(fix, project))
  assert.equal(readJournal().length, 2)
  writePlans(planUndo(readJournal()[0]).plans)
  assert.deepEqual(JSON.parse(readFileSync(join(config, 'settings.json'), 'utf8')), {})
})

// Root ignores file modes, so a read-only target cannot make a write fail there.
const asRoot = process.getuid?.() === 0

test('a fix whose second file cannot be written takes the first back and journals nothing', { skip: asRoot }, () => {
  const settings = join(config, 'settings.json')
  writeFileSync(settings, '{}\n')
  chmodSync(settings, 0o444)
  const plans = STATUS_LINE().map((fix) => planFix(fix, project))
  assert.throws(() => writePlans(plans), /settings\.json: .*EACCES.*; nothing was changed/)
  assert.ok(!existsSync(join(config, 'tokendoctor-statusline.sh')))
  assert.equal(readFileSync(settings, 'utf8'), '{}\n')
  assert.deepEqual(readJournal(), [])
})

test('an undo whose second file cannot go back puts the first back, and the entry still undoes later', { skip: asRoot }, () => {
  writePlans(STATUS_LINE().map((fix) => planFix(fix, project)))
  const settings = join(config, 'settings.json')
  const script = join(config, 'tokendoctor-statusline.sh')
  const applied = readFileSync(settings, 'utf8')
  const { plans } = planUndo(readJournal()[0])
  chmodSync(script, 0o000)
  assert.throws(() => writePlans(plans), /tokendoctor-statusline\.sh: .*EACCES.*; nothing was changed/)
  chmodSync(script, 0o755)
  assert.equal(readFileSync(settings, 'utf8'), applied)
  assert.equal(readJournal().length, 1)
  writePlans(planUndo(readJournal()[0]).plans)
  assert.ok(!existsSync(script))
  assert.deepEqual(JSON.parse(readFileSync(settings, 'utf8')), {})
})
