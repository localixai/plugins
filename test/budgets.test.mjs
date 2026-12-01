// The budgets in bench/budgets.json (LS-PERF-1): each is a limit this test measures, so a number
// in the README stays a test rather than a memory.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = new URL('..', import.meta.url).pathname
const budgets = JSON.parse(readFileSync(join(ROOT, 'bench', 'budgets.json'), 'utf8'))

// The frontmatter fields Claude Code lists to the model for a skill that is not hidden.
const LISTED = /^(name|description|argument-hint|when_to_use):.*$/gm

test('skill-listing: the text tokendoctor adds to every request stays within its budget', () => {
  let size = 0
  for (const skill of readdirSync(join(ROOT, 'skills'))) {
    const text = readFileSync(join(ROOT, 'skills', skill, 'SKILL.md'), 'utf8')
    const front = text.split('\n---')[0]
    size += (front.match(LISTED) ?? []).reduce((sum, line) => sum + line.length + 1, 0)
  }
  const { limit } = budgets['skill-listing']
  assert.ok(size <= limit, `${size} characters, the budget is ${limit} (bench/budgets.json)`)
})

test('every budget has a limit and says what it measures', () => {
  for (const [id, b] of Object.entries(budgets)) {
    assert.equal(typeof b.limit, 'number', id)
    assert.ok(String(b.about).length > 40, `${id}: say what it measures and why`)
  }
})
