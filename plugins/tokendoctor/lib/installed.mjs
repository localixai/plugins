// Which copy of tokendoctor a command runs from, for the commands that write its own options.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { settingsPath } from './collect.mjs'
import { pluginId } from './own-options.mjs'

/** A settings file as an object, {} when it is absent or unreadable (the write itself reports that). */
export function settingsOf(scope, project) {
  try {
    return JSON.parse(readFileSync(settingsPath(scope, project), 'utf8')) ?? {}
  } catch {
    return {}
  }
}

/** The id this copy is installed under (lib/own-options.mjs), as the settings that apply in `project` have it. */
export function installedId(project, root = fileURLToPath(new URL('..', import.meta.url))) {
  return pluginId(root, Object.assign({}, ...['user', 'project', 'local'].map((scope) => settingsOf(scope, project).enabledPlugins)))
}
