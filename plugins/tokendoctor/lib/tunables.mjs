// The settings tokendoctor-set may change: keys that move token use or cost, each checked against
// settings-reference.md or env-vars.md. `live`: Claude Code reloads settings files on change, except
// model and effortLevel (settings.md#when-edits-take-effect); env values are read at session start.
// Hooks, permissions and anything that widens what Claude
// may do are deliberately absent, so a model driving this tool cannot grant itself more.
import { optionOps } from './own-options.mjs'

const n = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max
const oneOf = (...xs) => (v) => xs.includes(v)
const bool = (v) => typeof v === 'boolean'
const str = (v) => typeof v === 'string' && v.length > 0 && v.length < 200
// What each model key accepts (model-config.md#model-aliases, settings-reference.md#advisormodel,
// env-vars.md): anything else would be sent to the API as a model name.
const fullId = /^claude-[a-z0-9.-]+(\[1m\])?$/
const model = (v) => typeof v === 'string' && (/^(default|best|opusplan|fable|opus|sonnet|haiku|opus\[1m\]|sonnet\[1m\])$/.test(v) || fullId.test(v))
// The advisor takes the fable, opus or sonnet alias or a full id.
const advisor = (v) => typeof v === 'string' && (/^(fable|opus|sonnet)$/.test(v) || /^claude-[a-z0-9.-]+$/.test(v))
// Subagents: an alias or a full id; `inherit` is the same as unset. `default` and opusplan are not models.
const subagent = (v) => typeof v === 'string' && (/^(inherit|best|fable|opus|sonnet|haiku|opus\[1m\]|sonnet\[1m\])$/.test(v) || fullId.test(v))
const envNum = (min, max) => (v) => /^\d+$/.test(String(v)) && Number(v) >= min && Number(v) <= max

export const TUNABLES = {
  autoCompactWindow: { check: n(100000, 1000000), live: true, about: 'tokens in context before auto-compaction, for every model (unset: tuned per model, 400K on a 1M one)' },
  autoCompactEnabled: { check: bool, live: true, about: 'automatic compaction on or off' },
  idleCompaction: { check: bool, live: true, about: 'compact a long idle conversation before its one-hour cache expires' },
  model: { check: model, live: false, about: 'default model for new sessions' },
  advisorModel: { check: advisor, live: true, about: 'advisor model (deprecated: Claude Code turns the advisor off from January 2027)' },
  effortLevel: { check: oneOf('low', 'medium', 'high', 'xhigh'), live: false, about: 'reasoning effort' },
  alwaysThinkingEnabled: { check: bool, live: true, about: 'extended thinking by default' },
  fastMode: { check: bool, live: true, about: 'fast mode (higher price per token)' },
  fastModePerSessionOptIn: { check: bool, live: true, about: 'fast mode only after /fast in a session' },
  includeGitInstructions: { check: bool, live: true, about: 'built-in git instructions and status in the system prompt' },
  bashOutputMaxChars: { check: n(4000, 128000), live: true, about: 'Bash output kept inline' },
  promptSuggestionEnabled: { check: bool, live: true, about: 'prompt suggestions (a small request after each reply)' },
  skillListingBudgetFraction: { check: (v) => typeof v === 'number' && v > 0 && v <= 0.1, live: true, about: 'share of context for the skill listing' },
  skillListingMaxDescChars: { check: n(100, 5000), live: true, about: 'characters per skill description in the listing' },
  outputStyle: { check: str, live: true, about: 'output style' },
  cleanupPeriodDays: { check: n(1, 3650), live: true, about: 'days transcripts are kept' },
  disableClaudeAiConnectors: { check: bool, live: true, about: 'claude.ai connectors off' },
  promptCacheTtl: { check: oneOf('5m', '1h'), live: true, about: 'main-conversation prompt cache TTL' },
  subagentPromptCacheTtl: { check: oneOf('5m', '1h'), live: true, about: 'subagent prompt cache TTL' },
  // tokendoctor's own options, kept where Claude Code keeps a plugin's (lib/own-options.mjs).
  'tokendoctor.slide': { option: 'slide', check: bool, live: false, about: 'where Claude Code compacts, elide old tool outputs instead of summarizing the conversation' },
  'tokendoctor.slideTo': { option: 'slideTo', check: n(20, 90), live: false, about: 'how far a slide frees the context, in percent of where Claude Code compacts' },
  'tokendoctor.keepalive': { option: 'keepalive', check: bool, live: true, about: 'keep the one-hour prompt cache of a long conversation warm through a pause, with a one-word fork shortly before it expires' },
  'env.CLAUDE_CODE_SUBAGENT_MODEL': { check: subagent, live: false, about: 'model for subagents without their own' },
  'env.CLAUDE_CODE_EFFORT_LEVEL': { check: oneOf('low', 'medium', 'high', 'xhigh', 'max'), live: false, about: 'effort, over /effort and effortLevel' },
  // A plain token count: the k and M suffixes need Claude Code 2.1.304, and outside 100K to 1M the value is clamped with a warning.
  'env.CLAUDE_CODE_AUTO_COMPACT_WINDOW': { check: envNum(100000, 1000000), live: false, about: 'auto-compact window in tokens, over the setting' },
  'env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE': { check: envNum(1, 100), live: false, about: 'percent of the window where auto-compaction triggers (can only lower it)' },
  'env.CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS': { check: envNum(100000, 1000000), live: false, about: 'context size from which idle compaction applies (default 200,000)' },
  maxEffortLevel: { check: oneOf('low', 'medium', 'high', 'xhigh', 'max'), live: true, about: 'highest effort any session, skill or subagent may use' },
  'env.MAX_MCP_OUTPUT_TOKENS': { check: envNum(1000, 200000), live: false, about: 'MCP tool output limit' },
  'env.BASH_MAX_OUTPUT_LENGTH': { check: envNum(1000, 150000), live: false, about: 'Bash output limit (bashOutputMaxChars wins)' },
  'env.ENABLE_TOOL_SEARCH': { check: (v) => /^(true|false|auto(:\d+)?)$/.test(String(v)), live: false, about: 'defer MCP tool definitions' },
  'env.CLAUDE_CODE_MAX_OUTPUT_TOKENS': { check: envNum(1000, 200000), live: false, about: 'max output tokens per response' },
  'env.CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS': { check: envNum(1000, 200000), live: false, about: 'Read tool output limit' },
  'env.CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS': { check: oneOf('1', '0'), live: false, about: 'drop built-in git instructions' },
}

// Parses a command-line value as JSON when it is one (true, 400000, "1h"), else keeps the text.
export function parseValue(raw) {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

/** The value as the settings hold it (a variable is always text), or throws with the reason it is refused. */
export function checked(key, value) {
  const t = TUNABLES[key]
  if (!t) throw new Error(`"${key}" is not a setting tokendoctor changes. Allowed: ${Object.keys(TUNABLES).join(', ')}`)
  if (value === undefined) return undefined
  const v = key.startsWith('env.') ? String(value) : value
  if (!t.check(v)) throw new Error(`${JSON.stringify(value)} is not a valid value for ${key} (${t.about})`)
  return v
}

/**
 * The settings ops for a change (`value` undefined unsets it), or throws with the reason it is refused.
 * tokendoctor's own options go under `id`, the copy's own; `settings` is the file about to change.
 */
export function tunableOps(key, value, { id, settings } = {}) {
  const v = checked(key, value)
  const { option } = TUNABLES[key]
  if (option) return optionOps(settings, id, option, v)
  return [v === undefined ? { op: 'unset', key } : { op: 'set', key, value: v }]
}
