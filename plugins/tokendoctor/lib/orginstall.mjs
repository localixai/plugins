// The system half of tokendoctor-org-install as plain shell commands, and the check that a tree is
// safe for root to run. Root never runs code a person can rewrite: the plugin cache is theirs, so a
// `sudo node <cache>/bin/...` would hand root whatever anything running as them put there. The
// commands use only the system's own cp, chown, chmod and tee, and can be read before they run.
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** A word for sh: single-quoted, with any single quote closed, escaped and reopened. */
export const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`

/**
 * The commands that install (or remove) the root-owned copy, the marketplace naming it and the
 * managed-settings drop-in. `cp -RL` copies what a link points to, never the link, and `chmod go-w`
 * leaves nothing in the copy writable by anyone but root.
 */
export function systemCommands({ root, parts, paths, dropIn, manifest, uninstall = false }) {
  if (uninstall) return [`sudo rm -f ${shq(paths.dropIn)}`, `sudo rm -rf ${shq(paths.marketplace)}`]
  const lines = [`sudo rm -rf ${shq(paths.plugin)}`]
  const dirs = new Set([paths.plugin, join(paths.marketplace, '.claude-plugin'), paths.dropInDir])
  for (const part of parts) if (part.includes('/')) dirs.add(join(paths.plugin, part.slice(0, part.lastIndexOf('/'))))
  lines.push(`sudo mkdir -p ${[...dirs].map(shq).join(' ')}`)
  for (const part of parts) lines.push(`sudo cp -RL ${shq(join(root, part))} ${shq(join(paths.plugin, part))}`)
  lines.push(tee(join(paths.marketplace, '.claude-plugin', 'marketplace.json'), manifest))
  lines.push(tee(paths.dropIn, dropIn))
  lines.push(`sudo chown -R 0:0 ${shq(paths.marketplace)} ${shq(paths.dropIn)}`)
  lines.push(`sudo chmod -R go-w ${shq(paths.marketplace)} ${shq(paths.dropIn)}`)
  return lines
}

// The text goes through printf's %s, so nothing in it is a shell word or an escape.
const tee = (file, text) => `printf '%s' ${shq(text)} | sudo tee ${shq(file)} > /dev/null`

/**
 * Why a tree is not safe for root to run from, or null: every entry must be owned by root and
 * writable by no one else, and none may be a link (a link's target is not checked).
 */
export function untrustedReason(path, { stat = lstatSync, list = readdirSync } = {}) {
  const st = stat(path)
  if (st.isSymbolicLink()) return `${path} is a link`
  if (st.uid !== 0) return `${path} is not owned by root`
  if (st.mode & 0o022) return `${path} is writable by others than root`
  if (!st.isDirectory()) return null
  for (const name of list(path)) {
    const reason = untrustedReason(join(path, name), { stat, list })
    if (reason) return reason
  }
  return null
}
