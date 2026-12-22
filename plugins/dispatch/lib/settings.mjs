// dispatch's settings: the plugin's `userConfig` options (.claude-plugin/plugin.json), which a person
// changes in /config or with `claude plugin configure dispatch@<marketplace>`. Claude Code passes
// them to the hooks as CLAUDE_PLUGIN_OPTION_<KEY>; a command the model runs gets no such variable,
// so it reads the same values from the user's settings file, where Claude Code saves them. One
// source either way: what /config shows is what every part of the plugin does.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Each option: its key in plugin.json, its kind, its default and bounds. */
export const OPTIONS = {
  maxAgents: { key: 'max_agents', kind: 'number', default: 2, min: 1, max: 8 },
  routeAgents: { key: 'route_agents', kind: 'boolean', default: true },
  limitAgents: { key: 'limit_agents', kind: 'boolean', default: false },
  trackAgents: { key: 'track_agents', kind: 'boolean', default: true },
  restoreQueue: { key: 'restore_queue', kind: 'boolean', default: true },
  days: { key: 'days', kind: 'number', default: 30, min: 1, max: 365 },
}

function coerce(spec, raw) {
  if (raw === undefined || raw === null || raw === '') return undefined
  if (spec.kind === 'boolean') {
    if (raw === true || raw === 'true') return true
    if (raw === false || raw === 'false') return false
    return undefined
  }
  const n = Number(raw)
  if (!Number.isFinite(n)) return undefined
  return Math.min(spec.max, Math.max(spec.min, Math.round(n)))
}

/** The options saved in the user's settings for this plugin under any marketplace, or null. */
export function savedOptions(cfg) {
  let settings
  try {
    settings = JSON.parse(readFileSync(join(cfg, 'settings.json'), 'utf8'))
  } catch {
    return null
  }
  const ids = Object.keys(settings.pluginConfigs || {}).filter((id) => id.startsWith('dispatch@'))
  // The marketplace install first; a working tree loaded with --plugin-dir is `dispatch@inline`.
  ids.sort((a, b) => (b === 'dispatch@localix-lab') - (a === 'dispatch@localix-lab') || (a < b ? -1 : 1))
  return ids.length ? { id: ids[0], options: settings.pluginConfigs[ids[0]]?.options || {} } : null
}

/**
 * The settings in effect, each with where it came from: `{ values, sources }`, a source being
 * `hook` (Claude Code passed it), `settings` (the user's settings file) or `default`.
 */
export function loadSettings(env = process.env, cfg = env.CLAUDE_CONFIG_DIR || join(env.HOME || '', '.claude')) {
  const saved = savedOptions(cfg)
  const values = {}
  const sources = {}
  for (const [name, spec] of Object.entries(OPTIONS)) {
    const fromHook = coerce(spec, env[`CLAUDE_PLUGIN_OPTION_${spec.key.toUpperCase()}`])
    const fromFile = coerce(spec, saved?.options[spec.key])
    values[name] = fromHook ?? fromFile ?? spec.default
    sources[name] = fromHook !== undefined ? 'hook' : fromFile !== undefined ? `settings (${saved.id})` : 'default'
  }
  return { values, sources }
}

/** The most agents at work at once in a session: its own `dispatch max`, else the setting. */
export const maxOf = (state, settings) => state?.max || settings.values.maxAgents
