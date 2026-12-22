// tokendoctor's own options (slide, slideTo, keepalive), kept where Claude Code keeps a plugin's:
// `pluginConfigs["tokendoctor@<marketplace>"].options`. Pure.
//
// The id depends on where the copy came from: `localix-lab` as documented, `tokendoctor` from before
// the marketplace was renamed, `tokendoctor-org` for this machine's own copy, `inline` for
// `--plugin-dir`. Claude Code's own dialog (`/plugin configure`, `--config` at install) writes under
// the id of the installed copy, so tokendoctor writes there too, and the two show one value. A reader
// takes every id, so what an older version wrote under the old name still counts until it is changed.
import { ORG_ID, ORG_MARKETPLACE } from './guard.mjs'

/** The id before the marketplace became localix-lab; every version up to 0.8.0 wrote under it. */
export const LEGACY_ID = 'tokendoctor@tokendoctor'
const INLINE_ID = 'tokendoctor@inline'
const isOurs = (id) => /^tokendoctor@/.test(id)

/** The id of the copy whose folder is `root`; `enabled` is `enabledPlugins` of the merged settings. */
export function pluginId(root, enabled = {}) {
  // An installed copy runs from <config>/plugins/cache/<marketplace>/tokendoctor/<version>.
  const cached = /[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]tokendoctor(?:[\\/]|$)/.exec(String(root ?? ''))
  if (cached) return `tokendoctor@${cached[1]}`
  // One loaded in place: this machine's own copy, a marketplace that is a folder, or --plugin-dir.
  if (String(root ?? '').split(/[\\/]/).includes(ORG_MARKETPLACE)) return ORG_ID
  const on = Object.keys(enabled ?? {}).filter((id) => isOurs(id) && enabled[id] !== false && id !== ORG_ID)
  return on.find((id) => id !== LEGACY_ID) ?? on[0] ?? INLINE_ID
}

/** The options `settings` hold under any id tokendoctor has had: `id`'s own first, then the newer over the old name's. */
export function ownOptions(settings, id = null) {
  const configs = settings?.pluginConfigs ?? {}
  const ids = Object.keys(configs).filter((k) => isOurs(k) && k !== id && k !== LEGACY_ID)
  return Object.assign({}, ...[LEGACY_ID, ...ids, id].map((k) => configs[k]?.options))
}

/** The person's own copies that are on, by id: they go off when this machine's copy takes over, or each would register its hooks and tools. */
export const personsCopies = (enabled) => Object.keys(enabled ?? {}).filter((id) => isOurs(id) && id !== ORG_ID && enabled[id] === true)

/** The person's copy to turn on again when this machine's goes: one that is off, the newer name first. */
export function copyToRestore(enabled) {
  const off = Object.keys(enabled ?? {}).filter((id) => isOurs(id) && id !== ORG_ID && enabled[id] === false)
  return off.find((id) => id !== LEGACY_ID) ?? off[0] ?? null
}

/** The settings path of one option under `id`. */
export const optionPath = (id, name) => `pluginConfigs.${id}.options.${name}`

/**
 * The ops that set one option, or with `value` undefined put its default back. A reset takes it out
 * under every id `settings` (the file about to change) has it under: left under the old name, the
 * value would come back.
 */
export function optionOps(settings, id, name, value) {
  if (value !== undefined) return [{ op: 'set', key: optionPath(id, name), value }]
  const configs = settings?.pluginConfigs ?? {}
  const held = Object.keys(configs).filter((k) => isOurs(k) && configs[k]?.options?.[name] !== undefined)
  return (held.length ? held : [id]).map((k) => ({ op: 'unset', key: optionPath(k, name) }))
}
