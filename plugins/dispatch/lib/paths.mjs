// Where Claude Code keeps transcripts and where dispatch keeps its own files.
import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

/** Claude Code's configuration folder. */
export const configDir = (env = process.env) => env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')

/**
 * dispatch's data folder: the one Claude Code gives the plugin (`${CLAUDE_PLUGIN_DATA}`, passed by
 * the hooks' environment and by the skills as `--data`), else the folder an install from the
 * marketplace gets, so a command run by hand reads the same files.
 */
export const dataDir = (given, env = process.env) =>
  given || env.CLAUDE_PLUGIN_DATA || join(configDir(env), 'plugins', 'data', 'dispatch-localix-lab')

/** The folder of one session's dispatch state. */
export const sessionDir = (data, sid) => join(data, 'sessions', sid.replace(/[^A-Za-z0-9-]/g, '_'))

/** The entries of a folder, or none where it is gone or unreadable. */
export function entries(dir, options) {
  try {
    return readdirSync(dir, options)
  } catch {
    return []
  }
}

export const statOf = (path) => statSync(path, { throwIfNoEntry: false })

/** A main session's transcript by its id, in any project, or null. */
export function sessionFile(cfg, sid) {
  const root = join(cfg, 'projects')
  for (const project of entries(root)) {
    const file = join(root, project, `${sid}.jsonl`)
    if (statOf(file)?.isFile()) return file
  }
  return null
}

/** The folder a session's subagents' transcripts live in. */
export const subagentsDir = (sessionPath) => join(sessionPath.replace(/\.jsonl$/, ''), 'subagents')

/** For a subagent's transcript, its id and the id of the session it belongs to. */
export function subagentOf(path) {
  const agent = basename(path).replace(/^agent-/, '').replace(/\.jsonl$/, '')
  return { agent, session: basename(dirname(dirname(path))) }
}
