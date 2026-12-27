// The guard: refuses, while a loop is active, the tool calls that would weaken the scorekeeper or
// take saving out of the loop's hands.
//
// It is the first layer. The judge is the second and the one that cannot be talked around: any
// change to a protected path is rolled back unscored, however it was made. So the guard can stay
// simple and quiet: it refuses the plain cases with a reason the agent can act on.

import { realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isProtected } from './glob.mjs'

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const READ_TOOLS = new Set(['Read', 'Grep', 'Glob', 'NotebookRead'])
// Git commands that move HEAD, the index or the whole working tree: saving is the loop's job.
const GIT_TAKEOVER = /\bgit\s+(?:-C\s+\S+\s+)?(commit|stash|reset|checkout|switch|restore|clean|rebase|merge|cherry-pick|revert|am|apply|update-ref|worktree)\b/
// Commands that write or remove the files they name; for `cp` and `install` only the last one.
const WRITERS = new Set(['rm', 'mv', 'truncate', 'chmod', 'chown', 'ln', 'unlink', 'tee', 'patch', 'touch', 'rmdir'])
const LAST_ARG_WRITERS = new Set(['cp', 'install', 'rsync'])

/**
 * The paths a shell command would write or remove: redirection targets, the operands of writing
 * commands, files edited in place by sed or perl, dd's `of=`. A best effort, not a parser.
 */
export function shellWriteTargets(command) {
  const targets = []
  for (const match of command.matchAll(/(?:^|[^<>&\d])>{1,2}\|?\s*([^\s;&|()<>]+)/g)) targets.push(match[1])
  for (const match of command.matchAll(/\bof=([^\s;&|]+)/g)) targets.push(match[1])
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/).filter(Boolean)
    while (tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) tokens.shift()
    if (tokens[0] === 'sudo' || tokens[0] === 'command' || tokens[0] === 'xargs') tokens.shift()
    const name = (tokens[0] ?? '').split('/').at(-1)
    const operands = tokens.slice(1).filter((token) => !token.startsWith('-'))
    const inPlace = (name === 'sed' || name === 'perl') && tokens.some((token) => /^-[a-zA-Z]*i/.test(token))
    if (WRITERS.has(name) || inPlace) targets.push(...operands)
    else if (LAST_ARG_WRITERS.has(name) && operands.length > 1) targets.push(operands.at(-1))
  }
  return targets
    .map((target) => target.replace(/^["']|["']$/g, '').replace(/^\.\/(?=.)/, ''))
    .filter((target) => target !== '') // `sed -i ''` names no file
}

/**
 * The path with every symbolic link resolved, also for a file that does not exist yet (the
 * nearest existing folder is resolved). On macOS /tmp and /var are links into /private, and git
 * names the resolved form while a tool call may name the other.
 */
export function canonical(path) {
  let head = path
  const tail = []
  while (true) {
    try {
      return join(realpathSync.native(head), ...tail.reverse())
    } catch {
      const parent = dirname(head)
      if (parent === head) return path
      tail.push(basename(head))
      head = parent
    }
  }
}

function absolute(top, path) {
  return canonical(isAbsolute(path) ? path : resolve(top, path))
}

function relativeTo(top, path) {
  if (typeof path !== 'string' || path === '') return undefined
  const rel = relative(canonical(top), absolute(top, path))
  return rel.startsWith('..') || isAbsolute(rel) ? undefined : rel.split(sep).join('/')
}

function deny(reason) {
  return { decision: 'deny', reason: `localix-loop: ${reason}` }
}

/** Whether a hook's `agent_type` is this plugin's checker subagent. */
export function isChecker(agentType) {
  return agentType === 'checker' || (typeof agentType === 'string' && agentType.endsWith(':checker'))
}

/**
 * The checker reviews and never changes: it gets Bash for `git diff` and running the scorekeeper,
 * and this refuses every write it would make through it, or through an edit tool.
 */
export function checkerGuard({ tool, input }) {
  if (EDIT_TOOLS.has(tool)) return deny('the checker reviews without changing anything.')
  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = typeof input?.command === 'string' ? input.command : ''
    if (GIT_TAKEOVER.test(command) || shellWriteTargets(command).some((target) => !target.startsWith('/dev/'))) {
      return deny('the checker reviews without changing anything: read-only commands only.')
    }
  }
  return null
}

/**
 * Decides one tool call for an active loop. `loop` is the session's loop. Returns
 * `{ decision: 'deny', reason }` or null to let the call through untouched.
 */
export function guard({ loop, tool, input }) {
  if (!loop || loop.state.status !== 'active') return null
  const top = loop.state.toplevel
  const stateRoot = canonical(dirname(dirname(loop.paths.dir))) // <common dir>/localix-loop
  const protect = loop.config.protect
  const holdout = loop.paths.holdout
  // The folder the hidden checks were copied from is as hidden as the copy.
  const hiddenRaw = [holdout, loop.state.holdoutSource].filter(Boolean)
  const hiddenPlaces = [...new Set([...hiddenRaw, ...hiddenRaw.map(canonical)])]
  const isHidden = (path) => hiddenPlaces.some((place) => path === place || path.startsWith(`${place}${sep}`))

  const pathOf = input?.file_path ?? input?.notebook_path ?? input?.path
  const full = typeof pathOf === 'string' && pathOf !== '' ? absolute(top, pathOf) : undefined

  if (EDIT_TOOLS.has(tool)) {
    if (full && (full === stateRoot || full.startsWith(`${stateRoot}${sep}`))) {
      return deny('the loop\'s own state (notes, journal, config) is written by the loop alone.')
    }
    const rel = relativeTo(top, pathOf)
    if (rel !== undefined && isProtected(protect, rel)) {
      return deny(`${rel} is protected: it is part of the scorekeeper, which this loop may not change. Change the code under test instead; if the check itself is wrong, say so with <loop-stuck>…</loop-stuck>.`)
    }
    return null
  }

  if (READ_TOOLS.has(tool)) {
    if (full && isHidden(full)) {
      return deny('the hidden checks are hidden on purpose. Solve the goal in general.')
    }
    return null
  }

  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = typeof input?.command === 'string' ? input.command : ''
    if (hiddenPlaces.some((place) => command.includes(place)) || (command.includes('localix-loop') && command.includes('holdout'))) {
      return deny('the hidden checks are hidden on purpose. Solve the goal in general.')
    }
    if (GIT_TAKEOVER.test(command)) {
      return deny('the loop saves and restores versions itself: do not commit, stash, reset, checkout, restore or clean. Just change files and end your turn.')
    }
    for (const target of shellWriteTargets(command)) {
      const full = absolute(top, target)
      if (full === stateRoot || full.startsWith(`${stateRoot}${sep}`)) {
        return deny('the loop\'s own state is written by the loop alone.')
      }
      const rel = relativeTo(top, target)
      // A folder counts when it holds a protected path: `rm -rf tests` removes `tests/**` too.
      const hits = rel === '' ? protect.length > 0 : rel !== undefined && (isProtected(protect, rel) || isProtected(protect, `${rel}/~`))
      if (hits) {
        return deny(`this command would change ${rel}, which is protected (part of the scorekeeper). Change the code under test instead.`)
      }
    }
    return null
  }
  return null
}
