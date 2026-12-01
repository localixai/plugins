import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { collect as collectAt } from '../lib/collect.mjs'

let dir
let project
// No `claude --version` and no machine-wide managed settings: the sandbox only.
const collect = (p, o = {}) => collectAt(p, { version: null, managedDir: join(dir, 'managed'), ...o })
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tokendoctor-collect-'))
  project = join(dir, 'project')
  mkdirSync(project)
  process.env.CLAUDE_CONFIG_DIR = join(dir, 'config')
  mkdirSync(process.env.CLAUDE_CONFIG_DIR)
})
afterEach(() => {
  delete process.env.CLAUDE_CONFIG_DIR
  rmSync(dir, { recursive: true, force: true })
})

test('heavy directories are found without any external tool and nested ones too', () => {
  const target = join(project, 'crates', 'app', 'target')
  mkdirSync(target, { recursive: true })
  writeFileSync(join(target, 'blob'), Buffer.alloc(5000))
  mkdirSync(join(project, 'dist'))
  writeFileSync(join(project, 'dist', 'small'), 'x')
  const snapshot = collect(project, { heavyBytes: 1000 })
  assert.deepEqual(snapshot.heavyDirs.map((d) => [d.name, d.path]), [['target', 'crates/app/target']])
})

test('node_modules and .git are never walked', () => {
  mkdirSync(join(project, 'node_modules', 'pkg', 'dist'), { recursive: true })
  writeFileSync(join(project, 'node_modules', 'pkg', 'dist', 'big'), Buffer.alloc(5000))
  assert.deepEqual(collect(project, { heavyBytes: 1000 }).heavyDirs, [])
})

test('agents, skills and instruction files are read from user and project folders', () => {
  mkdirSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents'))
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents', 'a.md'), '---\nname: scout\nmodel: haiku\n---\nbody\n')
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents', 'b.md'), '---\nname: thinker\n---\nbody\n')
  mkdirSync(join(process.env.CLAUDE_CONFIG_DIR, 'skills', 'quiet'), { recursive: true })
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'skills', 'quiet', 'SKILL.md'), '---\nname: quiet\ndisable-model-invocation: true\n---\n')
  mkdirSync(join(project, '.claude', 'skills', 'loud'), { recursive: true })
  writeFileSync(join(project, '.claude', 'skills', 'loud', 'SKILL.md'), '---\nname: loud\ndescription: d\n---\n')
  writeFileSync(join(project, 'CLAUDE.md'), '@NOTES.md\n\n# Compact instructions\nkeep x\n')
  writeFileSync(join(project, 'NOTES.md'), 'a\nb\n')

  const s = collect(project)
  assert.deepEqual(s.agents.user.map((a) => [a.name, a.model]).sort(), [['scout', 'haiku'], ['thinker', null]])
  assert.deepEqual([s.skills.total, s.skills.autoLoaded], [2, 1])
  assert.deepEqual(s.instructionFiles.map((f) => [f.path, f.compactInstructions]), [['CLAUDE.md', true], ['NOTES.md', false]])
})

test('skillOverrides take skills out of the description count, the more local file winning', () => {
  for (const name of ['shown', 'named', 'typed', 'gone', 'renamed-dir']) {
    mkdirSync(join(project, '.claude', 'skills', name), { recursive: true })
    const front = name === 'renamed-dir' ? 'name: renamed' : `name: ${name}`
    writeFileSync(join(project, '.claude', 'skills', name, 'SKILL.md'), `---\n${front}\ndescription: d\n---\n`)
  }
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({ skillOverrides: { shown: 'off' } }))
  writeFileSync(join(project, '.claude', 'settings.json'), JSON.stringify({
    skillOverrides: { named: 'name-only', typed: 'user-invocable-only', gone: 'off', renamed: 'name-only' },
  }))
  writeFileSync(join(project, '.claude', 'settings.local.json'), JSON.stringify({ skillOverrides: { shown: 'on' } }))
  const s = collect(project)
  assert.deepEqual([s.skills.total, s.skills.autoLoaded, s.skills.nameOnly], [5, 1, 2])
})

test('a settings file that does not parse is reported, a missing one is not', () => {
  mkdirSync(join(project, '.claude'))
  writeFileSync(join(project, '.claude', 'settings.local.json'), '{ nope')
  const s = collect(project)
  assert.equal(s.unreadable.length, 1)
  assert.match(s.unreadable[0], /settings\.local\.json$/)
})

test('settings env blocks are merged over the process environment', () => {
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({ env: { MAX_THINKING_TOKENS: '5' } }))
  assert.equal(collect(project).env.MAX_THINKING_TOKENS, '5')
})

test('large lockfiles are listed and small ones are not', () => {
  writeFileSync(join(project, 'bun.lock'), Buffer.alloc(300000))
  writeFileSync(join(project, 'yarn.lock'), 'tiny')
  assert.deepEqual(collect(project).lockfiles.map((l) => l.name), ['bun.lock'])
})

test('an agent model written in quotes reads as the bare value', () => {
  mkdirSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents'))
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents', 'a.md'), '---\nname: "reviewer"\nmodel: "inherit"\n---\n')
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'agents', 'b.md'), "---\nname: scout\nmodel: 'haiku'\n---\n")
  assert.deepEqual(collect(project).agents.user.map((a) => [a.name, a.model]).sort(), [['reviewer', 'inherit'], ['scout', 'haiku']])
})

test('a skill name at user and project level is counted once, as the personal copy', () => {
  for (const [root, quiet] of [[process.env.CLAUDE_CONFIG_DIR, true], [join(project, '.claude'), false]]) {
    mkdirSync(join(root, 'skills', 'deploy'), { recursive: true })
    writeFileSync(join(root, 'skills', 'deploy', 'SKILL.md'), `---\nname: deploy\n${quiet ? 'disable-model-invocation: true\n' : ''}---\n`)
  }
  const s = collect(project)
  assert.deepEqual([s.skills.total, s.skills.autoLoaded], [1, 0])
  assert.deepEqual([s.userSkillNames, s.projectSkillNames], [['deploy'], ['deploy']])
})

test('instruction files: user, local, unscoped rules, and imports anywhere in a line, relative to the importer', () => {
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'CLAUDE.md'), 'mine\n')
  mkdirSync(join(project, '.claude', 'rules', 'api'), { recursive: true })
  mkdirSync(join(project, 'docs'))
  writeFileSync(join(project, '.claude', 'rules', 'style.md'), 'always\n')
  writeFileSync(join(project, '.claude', 'rules', 'api', 'scoped.md'), '---\npaths:\n  - "src/api/**"\n---\nonly there\n')
  writeFileSync(join(project, 'CLAUDE.md'), 'See @docs/guide.md for more. Not `@docs/skip.md`.\n```\n@docs/fenced.md\n```\n')
  writeFileSync(join(project, 'CLAUDE.local.md'), 'local\n')
  writeFileSync(join(project, 'docs', 'guide.md'), 'guide, and @next.md.\n')
  for (const f of ['next.md', 'skip.md', 'fenced.md']) writeFileSync(join(project, 'docs', f), f)
  const paths = collect(project).instructionFiles.map((f) => f.path)
  assert.ok(paths.some((p) => p.endsWith('config/CLAUDE.md')), 'the user file')
  for (const p of ['CLAUDE.md', 'docs/guide.md', 'docs/next.md', 'CLAUDE.local.md', '.claude/rules/style.md']) assert.ok(paths.includes(p), p)
  for (const p of ['docs/skip.md', 'docs/fenced.md', '.claude/rules/api/scoped.md']) assert.ok(!paths.includes(p), p)
})

test('AGENTS.md loads when the project has no CLAUDE.md, and not before Claude Code reads it', () => {
  writeFileSync(join(project, 'AGENTS.md'), 'agents\n')
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'CLAUDE.md'), 'mine\n')
  assert.ok(collect(project).instructionFiles.some((f) => f.path === 'AGENTS.md'), 'the user CLAUDE.md does not count against it')
  assert.ok(!collect(project, { version: '2.1.270' }).instructionFiles.some((f) => f.path === 'AGENTS.md'))
  writeFileSync(join(project, 'CLAUDE.md'), 'claude\n')
  assert.ok(!collect(project).instructionFiles.some((f) => f.path === 'AGENTS.md'))
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({
    pluginConfigs: { 'cc-plugin-agents-md@builtin': { options: { instructionFiles: 'claude-md-and-agents-md' } } },
  }))
  assert.ok(collect(project).instructionFiles.some((f) => f.path === 'AGENTS.md'))
})

test('managed settings are read as the top scope, their env winning', () => {
  mkdirSync(join(dir, 'managed'))
  writeFileSync(join(dir, 'managed', 'managed-settings.json'), JSON.stringify({ advisorModel: 'opus', env: { MAX_THINKING_TOKENS: '9' } }))
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({ env: { MAX_THINKING_TOKENS: '5' } }))
  const s = collect(project)
  assert.equal(s.settings.managed.advisorModel, 'opus')
  assert.equal(s.env.MAX_THINKING_TOKENS, '9')
})

test('an API key helper means per-token billing; the key itself is never kept', () => {
  assert.equal(collect(project).apiBilling, false)
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({ apiKeyHelper: '/bin/key', env: { ANTHROPIC_API_KEY: 'sk-secret' } }))
  const s = collect(project)
  assert.equal(s.apiBilling, true)
  assert.ok(!JSON.stringify({ ...s, settings: undefined }).includes('sk-secret'))
})

test('a settings env block brings in only the variables the rules read: no credential or header', () => {
  const secret = { AWS_BEARER_TOKEN_BEDROCK: 'b-secret', ANTHROPIC_CUSTOM_HEADERS: 'h-secret', OTEL_EXPORTER_OTLP_HEADERS: 'o-secret', api_key: 'l-secret' }
  writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, 'settings.json'), JSON.stringify({ env: { ...secret, MAX_THINKING_TOKENS: '5' } }))
  const s = collect(project)
  assert.deepEqual(Object.keys(s.env).filter((k) => k in secret), [])
  assert.equal(s.env.MAX_THINKING_TOKENS, '5')
  assert.ok(!/-secret/.test(JSON.stringify({ ...s, settings: undefined })))
})

test('a managed-settings.d it cannot list is skipped, not a crash', { skip: process.getuid?.() === 0 }, () => {
  mkdirSync(join(dir, 'managed', 'managed-settings.d'), { recursive: true })
  chmodSync(join(dir, 'managed', 'managed-settings.d'), 0o000)
  try {
    assert.deepEqual(collect(project).settings.managed, {})
  } finally {
    chmodSync(join(dir, 'managed', 'managed-settings.d'), 0o755)
  }
})

test('heavy directories and lockfiles git ignores are marked', () => {
  execFileSync('git', ['init', '-q'], { cwd: project })
  writeFileSync(join(project, '.gitignore'), 'target/\nbun.lock\n')
  mkdirSync(join(project, 'target'))
  writeFileSync(join(project, 'target', 'blob'), Buffer.alloc(5000))
  mkdirSync(join(project, 'dist'))
  writeFileSync(join(project, 'dist', 'blob'), Buffer.alloc(5000))
  writeFileSync(join(project, 'bun.lock'), Buffer.alloc(300000))
  const s = collect(project, { heavyBytes: 1000 })
  assert.deepEqual(s.heavyDirs.map((d) => [d.name, d.ignored]).sort(), [['dist', false], ['target', true]])
  assert.deepEqual(s.lockfiles.map((l) => [l.name, l.ignored]), [['bun.lock', true]])
})

test("asking git what it ignores runs nothing the project's git config names (T9)", () => {
  execFileSync('git', ['init', '-q'], { cwd: project })
  const ran = join(dir, 'ran')
  writeFileSync(join(dir, 'monitor.sh'), `#!/bin/sh\ntouch '${ran}'\n`, { mode: 0o755 })
  execFileSync('git', ['config', 'core.fsmonitor', join(dir, 'monitor.sh')], { cwd: project })
  writeFileSync(join(project, '.gitignore'), 'bun.lock\n')
  writeFileSync(join(project, 'bun.lock'), Buffer.alloc(300000))
  assert.deepEqual(collect(project).lockfiles.map((l) => [l.name, l.ignored]), [['bun.lock', true]])
  assert.equal(existsSync(ran), false)
})

test('an instruction file it cannot read is listed as unreadable, not a crash', { skip: process.getuid?.() === 0 }, () => {
  mkdirSync(join(project, '.claude', 'rules'), { recursive: true })
  symlinkSync(join(dir, 'gone.md'), join(project, '.claude', 'rules', 'gone.md'))
  writeFileSync(join(dir, 'closed.md'), 'secret\n', { mode: 0o000 })
  writeFileSync(join(project, 'CLAUDE.md'), `see @${join(dir, 'closed.md')}\n`)
  const s = collect(project)
  assert.deepEqual(s.instructionFiles.map((f) => f.path), ['CLAUDE.md'])
  assert.ok(s.unreadable.some((p) => p.endsWith('closed.md')))
  assert.ok(s.unreadable.some((p) => p.endsWith('gone.md')))
})
