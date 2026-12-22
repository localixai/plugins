// Reads the user's configuration into the plain snapshot the rules consume. Read-only.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { guardState, systemDir } from './guard.mjs'
import { instructionFiles } from './instructions.mjs'
import { scanPrompt } from './prompts.mjs'

// The process variables the rules read; a settings file's `env` block is added over them.
const ENV_KEYS = [
  'ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL',
  'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'ANTHROPIC_DEFAULT_FABLE_MODEL',
  'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_CODE_USE_MANTLE',
  'CLAUDE_CODE_USE_ANTHROPIC_AWS', 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD',
  'CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS', 'CLAUDE_CODE_SUBAGENT_MODEL', 'CLAUDE_CODE_SUBAGENT_MODEL_FORCE',
  'CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS', 'CLAUDE_CODE_DISABLE_ADVISOR_TOOL',
  'DISABLE_PROMPT_CACHING', 'DISABLE_PROMPT_CACHING_HAIKU', 'DISABLE_PROMPT_CACHING_SONNET', 'DISABLE_PROMPT_CACHING_OPUS',
  'DISABLE_PROMPT_CACHING_FABLE', 'FORCE_PROMPT_CACHING_5M', 'CLAUDE_CODE_PROMPT_CACHE_TTL',
  'DISABLE_TELEMETRY', 'DO_NOT_TRACK', 'DISABLE_GROWTHBOOK', 'CLAUDE_CODE_DISABLE_FEATURE_FLAGS',
  'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
  'CLAUDE_CODE_AUTO_COMPACT_WINDOW', 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE', 'CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS',
  'DISABLE_AUTO_COMPACT', 'DISABLE_COMPACT', 'CLAUDE_CODE_DISABLE_1M_CONTEXT',
  'MAX_THINKING_TOKENS', 'CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING', 'CLAUDE_CODE_EFFORT_LEVEL',
  'MAX_MCP_OUTPUT_TOKENS', 'ENABLE_TOOL_SEARCH', 'CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS',
  'BASH_MAX_OUTPUT_LENGTH', 'CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS',
]
// Credentials that bill by the token, where five minutes is the default cache lifetime. Only whether
// one is set is kept, never its value.
const API_BILLING = ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY',
  'CLAUDE_CODE_USE_MANTLE', 'CLAUDE_CODE_USE_ANTHROPIC_AWS', 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD']
const SCOPES = ['user', 'project', 'local', 'managed']

const HEAVY_NAMES = new Set(['target', 'dist', 'build', 'coverage', '.turbo', '.next', '.cache'])
const HEAVY_BYTES = 100e6
const LOCKFILES = ['bun.lock', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'poetry.lock', 'uv.lock']
const LOCKFILE_BYTES = 200e3
const MAX_DEPTH = 4
// Files that mark a language with an official code intelligence plugin (code-intelligence.md).
const LANGUAGE_MARKERS = [
  ['tsconfig.json', 'typescript-lsp'],
  ['pyproject.toml', 'pyright-lsp'],
  ['requirements.txt', 'pyright-lsp'],
  ['go.mod', 'gopls-lsp'],
  ['Cargo.toml', 'rust-analyzer-lsp'],
  ['Gemfile', 'ruby-lsp'],
  ['pom.xml', 'jdtls-lsp'],
  ['build.gradle', 'jdtls-lsp'],
  ['build.gradle.kts', 'kotlin-lsp'],
  ['Package.swift', 'swift-lsp'],
  ['composer.json', 'php-lsp'],
  ['CMakeLists.txt', 'clangd-lsp'],
]

export function configDir(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
}

export function settingsPath(scope, project, env = process.env) {
  if (scope === 'user') return join(configDir(env), 'settings.json')
  if (scope === 'project') return join(project, '.claude', 'settings.json')
  return join(project, '.claude', 'settings.local.json')
}

// A missing file is an empty object; a file that exists but does not parse is reported.
function readJson(path, unreadable) {
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    unreadable?.push(path.replace(homedir(), '~'))
    return {}
  }
}

function claudeVersion() {
  try {
    const out = execFileSync('claude', ['--version'], { encoding: 'utf8', timeout: 15000 })
    return /\d+\.\d+\.\d+/.exec(out)?.[0] ?? null
  } catch {
    return null
  }
}

function agentInfo(dir) {
  if (!existsSync(dir)) return []
  const agents = []
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (e.name.endsWith('.md')) {
        const text = readFileSync(join(d, e.name), 'utf8')
        const head = text.split('\n---')[0]
        // YAML may quote a value: `model: "inherit"` is inherit.
        const field = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(head)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2')
        agents.push({ name: field('name') ?? e.name.slice(0, -3), model: field('model') ?? null, path: join(d, e.name).replace(homedir(), '~'), prompts: scanPrompt(text) })
      }
    }
  }
  walk(dir)
  return agents
}

// Counts skills and how many of them put a description in every session's context. `overrides` is
// the merged `skillOverrides` setting: "name-only" lists a skill without its description,
// "user-invocable-only" and "off" hide it from Claude (skills.md#override-skill-visibility-from-settings).
function countSkills(dirs, overrides = {}) {
  let total = 0
  let autoLoaded = 0
  let nameOnly = 0
  const names = []
  // Skills whose frontmatter names a model: each use is a model switch unless it runs as a fork.
  const models = []
  // One copy of a name loads, the personal one before the project's (skills.md#resolve-skills-that-share-a-name),
  // so `dirs` comes personal first and a later copy is skipped. Names compare without case.
  const seen = new Set()
  for (const dir of dirs) {
    if (!existsSync(dir)) continue
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, e.name, 'SKILL.md')
      if (!existsSync(file) || seen.has(e.name.toLowerCase())) continue
      seen.add(e.name.toLowerCase())
      total++
      names.push(e.name)
      const head = readFileSync(file, 'utf8').split('\n---')[0]
      const named = /^name:\s*["']?([^"'\s]+)/m.exec(head)?.[1]
      const state = overrides[named] ?? overrides[e.name] ?? 'on'
      const quiet = /^disable-model-invocation:\s*(true|yes|on|1)\s*$/m.test(head)
      if (!quiet && state === 'on') autoLoaded++
      else if (!quiet && state === 'name-only') nameOnly++
      const model = /^model:\s*["']?([^"'\s]+)/m.exec(head)?.[1]
      if (model && model !== 'inherit') models.push({ name: e.name, model, fork: /^context:\s*["']?fork/m.test(head) })
    }
  }
  return { total, autoLoaded, nameOnly, names, models }
}

// Which of these project-relative paths git ignores: Grep skips them (tools-reference.md#grep-tool-behavior).
// Outside a repository, or without git, none.
function gitIgnored(project, paths) {
  if (!paths.length) return new Set()
  const list = (out) => new Set(String(out ?? '').split('\n').filter(Boolean))
  try {
    // The project may be unvetted (T9): its config must not start a program (core.fsmonitor), and a
    // read writes no lock into it.
    const args = ['-c', 'core.fsmonitor=false', '-C', project, 'check-ignore', '--stdin']
    const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' }
    return list(execFileSync('git', args, { input: paths.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 15000, env }))
  } catch (e) {
    // Exit 1 means none is ignored; 128, not a repository.
    return list(e.stdout)
  }
}

const markIgnored = (project, items, pathOf) => {
  const ignored = gitIgnored(project, items.map(pathOf))
  return items.map((x) => ({ ...x, ignored: ignored.has(pathOf(x)) }))
}

// The built-in agents-md plugin's choice of instruction files, from user or managed settings (memory.md#choose-which-instruction-files-load).
function instructionMode(settings) {
  const pick = (sc) => ['cc-plugin-agents-md@builtin', 'agents-md@builtin'].map((id) => settings[sc].pluginConfigs?.[id]?.options?.instructionFiles).find(Boolean)
  return pick('managed') ?? pick('user')
}

// Sums file sizes in JS (no external `du`), stopping once the threshold is reached.
function dirBytes(path, limit) {
  let total = 0
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (total >= limit) return
      const full = join(dir, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) walk(full)
      else {
        try {
          total += lstatSync(full).size
        } catch {}
      }
    }
  }
  walk(path)
  return total
}

function heavyDirs(project, heavyBytes) {
  const found = []
  const walk = (dir, depth) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink() || e.name === '.git' || e.name === 'node_modules') continue
      const path = join(dir, e.name)
      if (HEAVY_NAMES.has(e.name)) {
        if (found.length < 20) found.push({ name: e.name, path: path.replace(project + '/', ''), bytes: dirBytes(path, heavyBytes) })
      } else if (depth < MAX_DEPTH) walk(path, depth + 1)
    }
  }
  walk(project, 0)
  return found.filter((d) => d.bytes >= heavyBytes)
}

function languageMarkers(project) {
  return [...new Set(LANGUAGE_MARKERS.filter(([file]) => existsSync(join(project, file))).map(([, plugin]) => plugin))]
}

function largeLockfiles(project) {
  return LOCKFILES.flatMap((name) => {
    try {
      const bytes = statSync(join(project, name)).size
      return bytes >= LOCKFILE_BYTES ? [{ name, bytes }] : []
    } catch {
      return []
    }
  })
}

// Reads only the MCP server keys of ~/.claude.json: the file also holds account data.
function mcpServerCount(project) {
  const home = process.env.CLAUDE_CONFIG_DIR ? join(process.env.CLAUDE_CONFIG_DIR, '.claude.json') : join(homedir(), '.claude.json')
  const raw = readJson(home)
  const top = Object.keys(raw.mcpServers ?? {}).length
  const local = Object.keys(raw.projects?.[project]?.mcpServers ?? {}).length
  const shared = Object.keys(readJson(join(project, '.mcp.json')).mcpServers ?? {}).length
  return top + local + shared
}

// Lists combine, objects merge key by key, single values: the later file wins (managed-settings.md).
function mergeManaged(a, b) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) {
    if (Array.isArray(v) && Array.isArray(out[k])) out[k] = [...new Set([...out[k], ...v])]
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = mergeManaged(out[k], v)
    else out[k] = v
  }
  return out
}

/** The managed settings files merged, as Claude Code reads them: managed-settings.json, then .d/*.json. */
export function readManagedFiles(dir = systemDir(), unreadable) {
  let merged = readJson(join(dir, 'managed-settings.json'), unreadable)
  const d = join(dir, 'managed-settings.d')
  if (!existsSync(d)) return merged
  let names
  try {
    names = readdirSync(d)
  } catch {
    unreadable?.push(d.replace(homedir(), '~'))
    return merged
  }
  for (const name of names.filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort()) {
    merged = mergeManaged(merged, readJson(join(d, name), unreadable))
  }
  return merged
}

/** What guardState() needs, read from disk. Only `organizationType` is taken from the account. */
export function guardInputs(env = process.env) {
  const home = env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, '.claude.json') : join(homedir(), '.claude.json')
  const account = readJson(home).oauthAccount
  return {
    account: account ? { organizationType: account.organizationType } : undefined,
    env,
    managed: readManagedFiles(),
    mdm: process.platform === 'darwin' && existsSync('/Library/Managed Preferences/com.anthropic.claudecode.plist'),
    remote: readJson(join(configDir(env), 'remote-settings.json')),
  }
}

/**
 * The snapshot of one project. `version` skips running `claude --version` when the caller knows it
 * (null for unknown); `managedDir` is where managed settings and the managed CLAUDE.md live.
 */
export function collect(project = process.cwd(), { heavyBytes = HEAVY_BYTES, version, managedDir = systemDir() } = {}) {
  project = resolve(project)
  const unreadable = []
  // Managed settings outrank every file (settings.md#settings-precedence); the rules read them, no fix writes them.
  const settings = {
    user: readJson(settingsPath('user', project), unreadable),
    project: readJson(settingsPath('project', project), unreadable),
    local: readJson(settingsPath('local', project), unreadable),
    managed: readManagedFiles(managedDir, unreadable),
  }
  const env = {}
  for (const k of ENV_KEYS) if (process.env[k] !== undefined) env[k] = process.env[k]
  // Later scopes win a variable: local over project over user, managed over all. Only the names the
  // rules read, as for the process: `tokendoctor-audit --json` prints the snapshot, and an env block
  // holds credentials and headers under any name (AWS_BEARER_TOKEN_BEDROCK, ANTHROPIC_CUSTOM_HEADERS).
  for (const sc of SCOPES) {
    for (const k of ENV_KEYS) if (settings[sc].env?.[k] !== undefined) env[k] = settings[sc].env[k]
  }
  const apiBilling =
    API_BILLING.some((k) => process.env[k] || SCOPES.some((sc) => settings[sc].env?.[k])) || SCOPES.some((sc) => settings[sc].apiKeyHelper)
  const enabledPluginNames = [
    ...new Set(
      SCOPES.flatMap((sc) =>
        Object.entries(settings[sc].enabledPlugins ?? {})
          .filter(([, on]) => on)
          .map(([name]) => name),
      ),
    ),
  ]
  // Objects merge key by key across the scopes; the more local file wins a key.
  const skillOverrides = Object.assign({}, ...SCOPES.map((sc) => settings[sc].skillOverrides ?? {}))
  const skills = countSkills([join(configDir(), 'skills'), join(project, '.claude', 'skills')], skillOverrides)
  const claude = version === undefined ? claudeVersion() : version
  return {
    version: claude,
    project,
    configDir: configDir(),
    settings,
    env,
    apiBilling,
    unreadable,
    agents: {
      user: agentInfo(join(configDir(), 'agents')),
      project: agentInfo(join(project, '.claude', 'agents')),
    },
    userSkillNames: countSkills([join(configDir(), 'skills')]).names,
    projectSkillNames: countSkills([join(project, '.claude', 'skills')]).names,
    lockfiles: markIgnored(project, largeLockfiles(project), (l) => l.name),
    instructionFiles: instructionFiles(project, { configDir: configDir(), managedDir, version: claude, mode: instructionMode(settings), unreadable }),
    skills,
    enabledPluginNames,
    enabledPlugins: enabledPluginNames.length,
    languageMarkers: languageMarkers(project),
    mcpServers: mcpServerCount(project),
    heavyDirs: markIgnored(project, heavyDirs(project, heavyBytes), (d) => d.path),
    guard: guardState(guardInputs()),
  }
}

