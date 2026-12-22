import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scanPrompt } from '../lib/prompts.mjs'
import { clean, ids, only } from './rules-fixture.mjs'

const kinds = (text) => scanPrompt(text).map((p) => p.kind)

test('each kind is found on its own line, with the line number', () => {
  const text = [
    '# Guide',
    'IMPORTANT: run the tests.',
    'Always double-check your work before you answer.',
    'Think step by step before each edit.',
    'Always delegate searches to the scout subagent.',
  ].join('\n')
  assert.deepEqual(scanPrompt(text).map((p) => [p.kind, p.line]), [
    ['booster', 2], ['ritual', 3], ['reasoning', 4], ['delegation', 5],
  ])
})

test('plain guidance and named checks are left alone', () => {
  const text = [
    'Run `scripts/check` before calling a change done.',
    'Verify the release from outside: the page answers 200.',
    'Use a subagent when work is independent and can run in parallel.',
    'Never commit a secret; the key lives in .secrets/.',
    'Review the diff against the rules, citing their ids.',
    'This must stay under 300 lines.',
    '2. **Severity**: CRITICAL (silent failure), HIGH (poor message)',
    '- **Pre-ready double-check.** Run the suite once before the PR is ready.',
  ].join('\n')
  assert.deepEqual(kinds(text), [])
})

test('code, inline code, comments and frontmatter are not instructions', () => {
  const text = [
    '---',
    'description: IMPORTANT skill',
    '---',
    '```',
    'IMPORTANT = 1',
    '```',
    'Tags such as `<thinking>` are parsed here.',
    '<!-- MUST rewrite this',
    'NEVER ship -->',
    'A plain line.',
  ].join('\n')
  assert.deepEqual(kinds(text), [])
})

test('at most five lines of one kind are kept', () => {
  assert.equal(scanPrompt(Array(9).fill('You MUST do it.').join('\n')).length, 5)
})

test('the rules quote file and line, and stay silent without matches', () => {
  const prompts = scanPrompt('NEVER guess.\nWrap your thoughts in <thinking> tags.')
  const s = clean({ instructionFiles: [{ path: 'CLAUDE.md', lines: 2, compactInstructions: true, prompts }] })
  assert.match(only(s, 'instruction-boosters').detail, /CLAUDE\.md:1 "NEVER guess\."/)
  assert.equal(only(s, 'instruction-scripted-reasoning').severity, 'warn')
  assert.ok(!ids(clean()).some((id) => id.startsWith('instruction-')))
})

test('a subagent prompt is read too', () => {
  const s = clean()
  s.agents.project = [{ name: 'scout', model: 'haiku', path: '.claude/agents/scout.md', prompts: scanPrompt('Double check your answer.') }]
  assert.match(only(s, 'instruction-verification-ritual').detail, /scout\.md:1/)
})

test('/doctor prompt-audit is offered only where it exists and there is something to audit', () => {
  const prompts = scanPrompt('CRITICAL: be careful.')
  const s = clean({ version: '2.1.300', instructionFiles: [{ path: 'CLAUDE.md', lines: 2, compactInstructions: true, prompts }] })
  assert.ok(ids(s).includes('prompt-audit-available'))
  assert.ok(!ids({ ...s, version: '2.1.200' }).includes('prompt-audit-available'))
  assert.ok(!ids(clean({ version: '2.1.300' })).includes('prompt-audit-available'))
})
