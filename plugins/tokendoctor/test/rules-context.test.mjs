import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clean, ids, only } from './rules-fixture.mjs'

test('long instruction files and a missing compact section are flagged', () => {
  const long = clean({ instructionFiles: [{ path: 'AGENTS.md', lines: 300, compactInstructions: true }] })
  assert.match(only(long, 'instructions-long').detail, /AGENTS.md: 300 lines/)
  const none = clean({ instructionFiles: [{ path: 'CLAUDE.md', lines: 20, compactInstructions: false }] })
  assert.ok(ids(none).includes('compact-instructions-missing'))
  assert.ok(!ids(clean({ instructionFiles: [] })).includes('compact-instructions-missing'))
})

test('long instructions name the mechanisms that do cut context, and imports are not one of them', () => {
  const f = only(clean({ instructionFiles: [{ path: 'CLAUDE.md', lines: 300, compactInstructions: true }] }), 'instructions-long')
  assert.match(f.detail, /paths/)
  assert.match(f.detail, /imports? .*do(es)? not/i)
})

test('a large always-on surface lists what is large and says MCP tool definitions are deferred', () => {
  const s = clean({ skills: { total: 30, autoLoaded: 30, names: [] }, enabledPlugins: 9, mcpServers: 7 })
  const f = only(s, 'context-surface')
  assert.match(f.detail, /30 skills/)
  assert.match(f.detail, /9 enabled plugins/)
  assert.match(f.detail, /7 MCP servers/)
  assert.match(f.detail, /deferred/)
})

test('heavy directories git does not ignore get a project fix until a Read deny covers them', () => {
  const s = clean({ heavyDirs: [{ name: 'target', path: 'src-tauri/target', bytes: 39e9 }] })
  const f = only(s, 'heavy-dirs-not-denied')
  assert.deepEqual(f.fixes[0].ops[0], { op: 'add', key: 'permissions.deny', values: ['Read(./**/target/**)'] })
  assert.match(f.detail, /blocks Edit and Write/)
  s.settings.project.permissions = { deny: ['Read(./**/target/**)'] }
  assert.ok(!ids(s).includes('heavy-dirs-not-denied'))
})

test('a heavy directory git ignores is left alone: Grep already skips it', () => {
  const s = clean({ heavyDirs: [{ name: 'target', path: 'target', bytes: 39e9, ignored: true }] })
  assert.ok(!ids(s).includes('heavy-dirs-not-denied'))
})

test('large lockfiles are flagged until denied, with the real Read limit', () => {
  const s = clean({ lockfiles: [{ name: 'bun.lock', bytes: 500000 }] })
  const f = only(s, 'large-lockfile-readable')
  assert.equal(f.fixes[0].ops[0].values[0], 'Read(./bun.lock)')
  assert.match(f.detail, /25,000 tokens/)
  assert.doesNotMatch(f.detail, /tens of thousands/)
  s.settings.managed = { permissions: { deny: ['Read(./bun.lock)'] } }
  assert.ok(!ids(s).includes('large-lockfile-readable'), 'a managed deny counts')
  assert.ok(!ids(clean({ lockfiles: [{ name: 'bun.lock', bytes: 5e5, ignored: true }] })).includes('large-lockfile-readable'))
})

test('a skill at user and project level: the personal copy runs, the other never loads', () => {
  const s = clean({ userSkillNames: ['a', 'Deploy'], projectSkillNames: ['deploy'] })
  const f = only(s, 'duplicate-skills')
  assert.match(f.detail, /^Deploy\. Only one copy loads/)
  assert.doesNotMatch(f.detail, /Each copy adds a description/)
})

test('cache and team variables are flagged', () => {
  const s = clean()
  s.env.DISABLE_PROMPT_CACHING = '1'
  s.env.FORCE_PROMPT_CACHING_5M = '1'
  s.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS = '1'
  s.env.MAX_MCP_OUTPUT_TOKENS = '150000'
  assert.equal(only(s, 'prompt-caching-disabled').severity, 'warn')
  for (const id of ['prompt-cache-ttl-forced-short', 'agent-teams-enabled', 'mcp-output-limit-raised']) {
    assert.ok(ids(s).includes(id), id)
  }
  assert.ok(!ids({ ...clean(), env: { ...clean().env, DISABLE_PROMPT_CACHING: '0' } }).includes('prompt-caching-disabled'))
})

test('a five-minute main-conversation cache is flagged unless billing makes it the default', () => {
  const s = clean()
  s.settings.project.promptCacheTtl = '5m'
  const f = only(s, 'prompt-cache-ttl-5m')
  assert.deepEqual(f.fixes, [{ scope: 'project', inPlace: true, ops: [{ op: 'unset', key: 'promptCacheTtl' }] }])
  assert.ok(!ids({ ...s, apiBilling: true }).includes('prompt-cache-ttl-5m'))
  s.settings.local.promptCacheTtl = '1h'
  assert.ok(!ids(s).includes('prompt-cache-ttl-5m'), 'local wins over project')
  const env = clean({ env: { CLAUDE_CODE_PROMPT_CACHE_TTL: '5m' } })
  assert.match(only(env, 'prompt-cache-ttl-5m').detail, /CLAUDE_CODE_PROMPT_CACHE_TTL is 5m/)
  const sub = clean()
  sub.settings.user.subagentPromptCacheTtl = '5m'
  assert.ok(!ids(sub).includes('prompt-cache-ttl-5m'), 'subagents get five minutes by default anyway')
})

test('tool search turned off warns when MCP servers are configured; so do stripped betas', () => {
  const s = clean()
  s.env.ENABLE_TOOL_SEARCH = 'false'
  assert.equal(only(s, 'tool-search-off').severity, 'warn')
  s.env.ENABLE_TOOL_SEARCH = 'auto'
  assert.ok(!ids(s).includes('tool-search-off'))
  s.env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS = '1'
  const f = only(s, 'experimental-betas-off')
  assert.equal(f.severity, 'warn')
  assert.match(f.detail, /defer_loading/)
})

test('a raised Read limit is reported', () => {
  assert.match(only(clean({ env: { CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS: '100000' } }), 'file-read-limit-raised').detail, /100,000/)
  assert.ok(!ids(clean({ env: { CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS: '20000' } })).includes('file-read-limit-raised'))
})

test('a raised bashOutputMaxChars is reported; the variable alone does not enlarge what arrives inline', () => {
  const s = clean()
  s.env.BASH_MAX_OUTPUT_LENGTH = '150000'
  assert.ok(!ids(s).includes('bash-output-raised'))
  s.settings.user.bashOutputMaxChars = 200000
  assert.match(only(s, 'bash-output-raised').detail, /bashOutputMaxChars is 128000/)
  s.settings.project.bashOutputMaxChars = 20000
  assert.ok(!ids(s).includes('bash-output-raised'), 'project wins over user')
})

test('a typed project without its language server plugin is pointed at the plugin', () => {
  const s = clean({ languageMarkers: ['typescript-lsp', 'gopls-lsp'] })
  const f = only(s, 'code-intelligence-missing')
  assert.match(f.detail, /typescript-lsp@claude-plugins-official/)
  assert.match(f.detail, /gopls-lsp@claude-plugins-official/)
  assert.equal(f.fixes, undefined)
  s.enabledPluginNames = ['typescript-lsp@claude-plugins-official', 'gopls-lsp@claude-plugins-official']
  assert.ok(!ids(s).includes('code-intelligence-missing'))
})

test('an unreadable settings file is an error', () => {
  assert.equal(only(clean({ unreadable: ['~/.claude/settings.json'] }), 'settings-unreadable').severity, 'error')
})

test('every-tool hooks: "*", "" and no matcher all count, each scope gets a drop fix', () => {
  const s = clean()
  s.settings.user.hooks = {
    PreToolUse: [{ matcher: '*', hooks: [] }, { matcher: 'Bash', hooks: [] }, { hooks: [] }],
    PostToolUseFailure: [{ matcher: '', hooks: [] }],
    PermissionRequest: [{ matcher: '*', hooks: [] }],
    Stop: [{ hooks: [] }],
  }
  s.settings.project.hooks = { PostToolUse: [{ matcher: '*', hooks: [] }] }
  const f = only(s, 'every-tool-hooks')
  assert.match(f.detail, /^5 /)
  assert.deepEqual(f.fixes.map((x) => x.scope), ['user', 'project'])
  assert.deepEqual(f.fixes[0].ops, [{ op: 'dropHooks', matcher: '*' }])
})

test('a missing status line is fixed by installing the script and pointing statusLine at it', () => {
  const s = clean()
  delete s.settings.user.statusLine
  const f = only(s, 'no-statusline')
  assert.deepEqual(f.fixes[0], { scope: 'user', script: 'statusline.sh' })
  assert.equal(f.fixes[1].ops[0].key, 'statusLine')
  assert.match(f.fixes[1].ops[0].value.command, /tokendoctor-statusline\.sh$/)
  assert.match(f.detail, /jq/)
  assert.match(f.detail, /token-weather/)
  assert.match(f.detail, /2\.1\.287/)
  s.settings.managed = { statusLine: { type: 'command', command: 'x' } }
  assert.ok(!ids(s).includes('no-statusline'))
})

test('the slide on under a seated guard is a warning with the way out; not when it can run', () => {
  const on = (guard, id = 'tokendoctor@localix-lab') => {
    const s = clean({ guard })
    s.settings.user.pluginConfigs = { [id]: { options: { slide: true } } }
    return s
  }
  const blocked = { seated: true, reasons: ['you sign in with a Team plan'], orgInstalled: false, filesHidden: false, slideRuns: false }
  const f = only(on(blocked), 'slide-blocked-by-guard')
  assert.equal(f.severity, 'warn')
  assert.match(f.detail, /tokendoctor-org-install/)
  assert.ok(only(on(blocked, 'tokendoctor@tokendoctor'), 'slide-blocked-by-guard'), 'turned on by an older version')
  assert.equal(only(on({ ...blocked, slideRuns: true }), 'slide-blocked-by-guard'), undefined)
  assert.equal(only(clean({ guard: blocked }), 'slide-blocked-by-guard'), undefined)
})
