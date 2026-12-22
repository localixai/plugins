// What every rule file shares: the docs it links, the settings scopes and their precedence, and
// how a model name reads (family and version). Pure: nothing here touches the disk.

export const DOCS = {
  model: 'https://code.claude.com/docs/en/model-config.md',
  costs: 'https://code.claude.com/docs/en/costs.md',
  subagents: 'https://code.claude.com/docs/en/sub-agents.md',
  advisor: 'https://code.claude.com/docs/en/advisor.md',
  settings: 'https://code.claude.com/docs/en/settings.md',
  reference: 'https://code.claude.com/docs/en/settings-reference.md',
  skills: 'https://code.claude.com/docs/en/skills.md',
  env: 'https://code.claude.com/docs/en/env-vars.md',
  caching: 'https://code.claude.com/docs/en/prompt-caching.md',
  permissions: 'https://code.claude.com/docs/en/permissions.md',
  tools: 'https://code.claude.com/docs/en/tools-reference.md',
  commands: 'https://code.claude.com/docs/en/commands.md',
  // Anthropic's guidance on instructions written for older models (2026-12-08).
  harness: 'https://claude.dev/blog/unhobbling-agent-harnesses/',
}

/** Every scope a rule reads, in the order findings name them. */
export const SCOPES = ['user', 'project', 'local', 'managed']
/** The scopes a fix may write: managed settings belong to an administrator. */
export const WRITABLE = ['user', 'project', 'local']
/** Highest first: managed, then local, project, user (settings.md#settings-precedence). */
export const PRECEDENCE = ['managed', 'local', 'project', 'user']

export const truthy = (v) => v !== undefined && v !== '' && v !== '0' && v !== 'false'

export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number)
  const pb = String(b).split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d !== 0) return d
  }
  return 0
}

/** True when the installed release is known and older than `v`. */
export const olderThan = (s, v) => Boolean(s.version) && compareVersions(s.version, v) < 0

/**
 * The value that applies, read through the scopes from the highest: `get` takes a scope name and
 * returns that file's value, so `effective(s, (sc) => s.settings[sc].model)`.
 */
export function effective(s, get) {
  for (const scope of PRECEDENCE) {
    if (!s.settings[scope]) continue
    const value = get(scope)
    if (value !== undefined) return { value, scope }
  }
  return { value: undefined, scope: null }
}

export function scopesWith(s, key) {
  return SCOPES.filter((sc) => s.settings[sc][key] !== undefined)
}

export function modelFamily(name) {
  const m = String(name ?? '').toLowerCase()
  for (const family of ['fable', 'opus', 'sonnet', 'haiku']) if (m.includes(family)) return family
  return null
}

// The version each alias resolves to on the current release, per provider (model-config.md#model-aliases).
// An older release, a Bedrock region or an organization's list can give an earlier one.
const CLOUD = { opus: 506, sonnet: 506, haiku: 405, fable: 502 }
const ALIAS = { anthropic: { ...CLOUD, haiku: 505 }, aws: CLOUD, bedrock: CLOUD, mantle: CLOUD, other: CLOUD }
const PINS = { opus: 'ANTHROPIC_DEFAULT_OPUS_MODEL', sonnet: 'ANTHROPIC_DEFAULT_SONNET_MODEL', haiku: 'ANTHROPIC_DEFAULT_HAIKU_MODEL', fable: 'ANTHROPIC_DEFAULT_FABLE_MODEL' }

export function provider(env) {
  if (truthy(env.CLAUDE_CODE_USE_MANTLE)) return 'mantle'
  if (truthy(env.CLAUDE_CODE_USE_BEDROCK)) return 'bedrock'
  if (truthy(env.CLAUDE_CODE_USE_ANTHROPIC_AWS)) return 'aws'
  if (['CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD'].some((k) => truthy(env[k]))) return 'other'
  return 'anthropic'
}

/**
 * A model name as { family, version, oneM }: version is major * 100 + minor (Opus 4.7 is 407), null
 * when the name does not say and no alias resolves it; null for a name of no known family.
 */
export function parseModel(name, env = {}) {
  const raw = String(name ?? '').toLowerCase().trim()
  const oneM = raw.endsWith('[1m]')
  const bare = raw.replace(/\[1m\]$/, '')
  const alias = bare === 'best' ? 'opus' : bare
  if (ALIAS.anthropic[alias] !== undefined) {
    const pinned = env[PINS[alias]]
    if (pinned) return { ...parseModel(pinned), oneM }
    return { family: alias, version: ALIAS[provider(env)][alias], oneM }
  }
  const m = /(fable|opus|sonnet|haiku)-(\d)(?:[-.](\d{1,2}))?(?!\d)/.exec(bare)
  if (m) return { family: m[1], version: Number(m[2]) * 100 + Number(m[3] ?? 0), oneM }
  const family = modelFamily(bare)
  return family ? { family, version: null, oneM } : null
}

/** Models whose own window is 1M (model-config.md#default-auto-compact-thresholds). */
export function nativeOneM(m) {
  if (!m || m.version === null) return false
  return m.family === 'fable' || (m.family === 'sonnet' && m.version >= 500) || (m.family === 'haiku' && m.version >= 505) || (m.family === 'opus' && m.version >= 407)
}

// ANTHROPIC_DEFAULT_MODEL values Claude Code ignores (model-config.md#set-a-default-model-for-new-sessions).
const DEFAULT_MODEL_IGNORED = new Set(['default', 'inherit', 'opusplan', 'haiku'])

export function mainModel(s) {
  const { env } = s
  const saved = effective(s, (sc) => s.settings[sc].model).value
  const fallback = DEFAULT_MODEL_IGNORED.has(String(env.ANTHROPIC_DEFAULT_MODEL ?? '').toLowerCase()) ? undefined : env.ANTHROPIC_DEFAULT_MODEL
  // ANTHROPIC_DEFAULT_MODEL counts only when nothing else picks one.
  return env.ANTHROPIC_MODEL ?? saved ?? fallback ?? null
}

/** The main model read as a model; null when unset (the plan's default) or `default`. */
export function mainParsed(s) {
  const name = mainModel(s)
  if (!name || name === 'default') return null
  return parseModel(name === 'opusplan' ? 'opus' : name, s.env)
}

/** Lists names in a sentence, at most eight. */
export const listNames = (names) => `${names.slice(0, 8).join(', ')}${names.length > 8 ? `, and ${names.length - 8} more` : ''}`
