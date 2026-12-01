// Turns a finding's fixes into file changes and puts them back. applyOps is pure; the plans touch the
// disk only in writePlan. Every write is journalled with what it changed, so undo can reverse it.
import { createHash } from 'node:crypto'
import { appendFileSync, chmodSync, copyFileSync, lstatSync, mkdirSync, readFileSync, readlinkSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configDir, settingsPath } from './collect.mjs'

const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest']
const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'agents')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
// What is at a path without following a symlink there: a dangling link is present, not absent.
const at = (path, follow = false) => (follow ? statSync : lstatSync)(path, { throwIfNoEntry: false })
// A matcher of "*", "" or none runs the group on every occurrence of the event (hooks.md#matcher-patterns).
const matchesAll = (h) => h?.matcher === undefined || h.matcher === '' || h.matcher === '*'
const dropped = (op, h) => (op.matcher === '*' ? matchesAll(h) : h.matcher === op.matcher)

// Applies ops to a settings object and returns a new one. Dotted keys address nested objects
// ("env.FOO"); `add` unions values into an array, `remove` takes them out (and the key, once empty);
// `dropHooks` removes the groups with the matcher from the tool events ("*" means every group that
// matches all tools), `insertHooks` and `removeHooks` put given groups back or take them out. An
// event left empty is removed.
export function applyOps(settings, ops) {
  const out = structuredClone(settings)
  const setEvent = (event, groups) => {
    out.hooks ??= {}
    if (groups.length) out.hooks[event] = groups
    else delete out.hooks[event]
  }
  for (const op of ops) {
    if (op.op === 'dropHooks') {
      for (const event of TOOL_EVENTS) if (out.hooks?.[event]) setEvent(event, out.hooks[event].filter((h) => !dropped(op, h)))
      continue
    }
    if (op.op === 'insertHooks') {
      const groups = [...(out.hooks?.[op.event] ?? [])]
      for (const { index, group } of [...op.groups].sort((a, b) => a.index - b.index)) groups.splice(Math.min(index, groups.length), 0, group)
      setEvent(op.event, groups)
      continue
    }
    if (op.op === 'removeHooks') {
      setEvent(op.event, (out.hooks?.[op.event] ?? []).filter((h) => !op.groups.some((g) => same(g, h))))
      continue
    }
    const path = op.key.split('.')
    const last = path.pop()
    let node = out
    for (const p of path) node = node[p] = node[p] && typeof node[p] === 'object' ? node[p] : {}
    if (op.op === 'set') node[last] = op.value
    else if (op.op === 'unset') delete node[last]
    else if (op.op === 'add') node[last] = [...new Set([...(node[last] ?? []), ...op.values])]
    else if (op.op === 'remove') {
      const kept = (node[last] ?? []).filter((v) => !op.values.some((x) => same(x, v)))
      if (kept.length) node[last] = kept
      else delete node[last]
    }
  }
  return out
}

/** What each op actually changes in `settings`, in the journal's form; an op that changes nothing is left out. */
export function changesOf(settings, ops) {
  const changes = []
  let state = settings
  for (const op of ops) {
    if (op.op === 'set' || op.op === 'unset') {
      const before = valueAt(state, op.key)
      const after = op.op === 'set' ? op.value : undefined
      if (!same(before, after)) changes.push({ key: op.key, before, after })
    } else if (op.op === 'add' || op.op === 'remove') {
      const now = valueAt(state, op.key) ?? []
      const moved = op.values.filter((v, i) => op.values.indexOf(v) === i && now.some((x) => same(x, v)) === (op.op === 'remove'))
      if (moved.length) changes.push({ key: op.key, [op.op === 'add' ? 'added' : 'removed']: moved })
    } else {
      for (const event of op.event ? [op.event] : TOOL_EVENTS) {
        const groups = state.hooks?.[event] ?? []
        const hit = op.op === 'insertHooks'
          ? op.groups.filter(({ group }) => !groups.some((h) => same(h, group)))
          : groups.map((group, index) => ({ index, group })).filter(({ group }) => (op.op === 'dropHooks' ? dropped(op, group) : op.groups.some((g) => same(g, group))))
        if (hit.length) changes.push({ key: `hooks.${event}`, [op.op === 'insertHooks' ? 'inserted' : 'dropped']: hit })
      }
    }
    state = applyOps(state, [op])
  }
  return changes
}

/** The ops that reverse a journalled change in `current`, and what can no longer be put back. */
function reverse(change, current) {
  const now = valueAt(current, change.key)
  const event = change.key.slice('hooks.'.length)
  if (change.added) {
    const back = change.added.filter((v) => (now ?? []).some((x) => same(x, v)))
    return { ops: back.length ? [{ op: 'remove', key: change.key, values: back }] : [], kept: back.length < change.added.length ? [`${change.key}: some added values are gone already`] : [] }
  }
  if (change.removed) return { ops: [{ op: 'add', key: change.key, values: change.removed }], kept: [] }
  if (change.dropped) {
    const back = change.dropped.filter(({ group }) => !(now ?? []).some((h) => same(h, group)))
    return { ops: back.length ? [{ op: 'insertHooks', event, groups: back }] : [], kept: [] }
  }
  if (change.inserted) return { ops: [{ op: 'removeHooks', event, groups: change.inserted.map((x) => x.group) }], kept: [] }
  // A set or unset goes back only while the key still holds what this change wrote; a later change wins.
  if (!same(now, change.after)) return { ops: [], kept: [`${change.key}: changed again since (now ${JSON.stringify(now) ?? 'unset'})`] }
  return { ops: [change.before === undefined ? { op: 'unset', key: change.key } : { op: 'set', key: change.key, value: change.before }], kept: [] }
}

/** One change as a person reads it. */
export function describeChange(c) {
  if (c.added) return `${c.key}: + ${c.added.map((v) => JSON.stringify(v)).join(', ')}`
  if (c.removed) return `${c.key}: - ${c.removed.map((v) => JSON.stringify(v)).join(', ')}`
  if (c.dropped) return `${c.key}: removed ${c.dropped.length} hook group(s)`
  if (c.inserted) return `${c.key}: restored ${c.inserted.length} hook group(s)`
  return `${c.key}: ${JSON.stringify(c.before) ?? 'unset'} → ${JSON.stringify(c.after) ?? 'unset'}`
}

/** One journal entry as a person reads it; a group's parts in the order they were written. */
export const describeEntry = (e) =>
  e.kind === 'group' ? e.parts.map(describeEntry).join('; ') : e.kind === 'file' ? `${e.action} ${e.path}` : e.changes.map(describeChange).join(', ')

// Lines present in only one side, as a short -/+ summary (settings files are small and flat).
export function diffLines(before, after) {
  const a = before.split('\n')
  const b = after.split('\n')
  const inA = new Set(a)
  const inB = new Set(b)
  return [...a.filter((l) => !inB.has(l)).map((l) => `- ${l}`), ...b.filter((l) => !inA.has(l)).map((l) => `+ ${l}`)].join('\n')
}

export function planFix(fix, project, scopeOverride) {
  const scope = scopeOverride ?? fix.scope
  if (fix.template) {
    const base = scope === 'user' ? join(configDir(), 'agents') : join(project, '.claude', 'agents')
    const path = join(base, `${fix.template}.md`)
    return { kind: 'template', scope, path, source: join(TEMPLATES, `${fix.template}.md`), exists: Boolean(at(path)) }
  }
  if (fix.script) {
    const path = join(configDir(), `tokendoctor-${fix.script}`)
    return { kind: 'script', scope, path, source: join(TEMPLATES, '..', fix.script), exists: Boolean(at(path)) }
  }
  return planOps(settingsPath(scope, project), scope, fix.ops)
}

/**
 * The plans for a finding's fixes. `scope` moves a fix to another file, except a fix marked inPlace,
 * which is about a value found in its own scope: `scope` then picks the fixes of that scope only.
 */
export function planFixes(finding, project, scope) {
  if (!scope) return finding.fixes.map((fix) => planFix(fix, project))
  const fixes = finding.fixes.filter((fix) => !fix.inPlace || fix.scope === scope)
  if (!fixes.length) throw new Error(`"${finding.id}" changes the value where it was found (${[...new Set(finding.fixes.map((f) => f.scope))].join(', ')}), not in ${scope} settings.`)
  return fixes.map((fix) => planFix(fix, project, fix.inPlace ? undefined : scope))
}

// The plan for ops on one settings file, with what each op changes. A link there is never followed
// (T7): its plan only says what the change would be, for the person to make by hand.
export function planOps(path, scope, ops) {
  if (at(path)?.isSymbolicLink()) return planLink(path, scope, ops)
  const exists = Boolean(at(path))
  const before = exists ? readFileSync(path, 'utf8') : '{}\n'
  const parsed = JSON.parse(before)
  // Diff against the normalised original so only real changes show, not a reformatting.
  const normalized = JSON.stringify(parsed, null, 2) + '\n'
  const after = JSON.stringify(applyOps(parsed, ops), null, 2) + '\n'
  const drops = ops.every((o) => o.op === 'dropHooks') ? describeDrops(parsed, ops) : null
  return { kind: 'settings', scope, path, before, normalized, after, drops, changes: changesOf(parsed, ops), exists }
}

function planLink(path, scope, ops) {
  const target = readlinkSync(path)
  let current = null
  try {
    current = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    // Dangling, unreadable or not JSON: the change is described against an empty file.
  }
  return { kind: 'link', scope, path, target, dangling: !at(path, true), changes: changesOf(current ?? {}, ops), exists: true }
}

// What dropHooks would remove, one line per event: the hook commands in the groups that match.
function describeDrops(settings, ops) {
  return changesOf(settings, ops).map(({ key, dropped: gone }) => {
    const commands = gone.flatMap(({ group }) => (group.hooks ?? []).map((x) => x.command ?? x.type ?? 'hook'))
    return `remove ${gone.length} "${ops[0].matcher}" hook from ${key.slice(6)}: ${commands.join(', ')}`
  })
}

/** The value at a dotted key, undefined when absent. */
export function valueAt(settings, key) {
  return key.split('.').reduce((node, p) => (node && typeof node === 'object' ? node[p] : undefined), settings)
}

/** Where tokendoctor notes each change it writes, for /tokendoctor undo. */
export function journalPath() {
  return join(configDir(), 'tokendoctor', 'changes.jsonl')
}

/** The changes tokendoctor wrote, newest first. */
export function readJournal() {
  if (!at(journalPath())) return []
  return readFileSync(journalPath(), 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)]
      } catch {
        return []
      }
    })
    .reverse()
}

/**
 * The plans that put a journal entry back, and the parts that can no longer go back. A group's parts
 * (a script and the setting that runs it) go back together or not at all: either one alone leaves a
 * setting that runs nothing, or a script left behind.
 */
export function planUndo(entry) {
  if (entry.kind !== 'group') {
    const { plan, kept } = planUndoOne(entry)
    return { plans: plan ? [plan] : [], kept }
  }
  const parts = [...entry.parts].reverse().map(planUndoOne)
  const kept = parts.flatMap((p) => p.kept)
  if (parts.every((p) => p.plan)) return { plans: parts.map((p) => p.plan), kept }
  const what = entry.parts.map((p) => p.path).join(' and ')
  return { plans: [], kept: [...kept, `nothing put back: ${what} go back together`] }
}

function planUndoOne(entry) {
  if (entry.kind === 'file') {
    const now = at(entry.path)
    if (entry.action === 'removed') {
      if (now) return { plan: null, kept: [`${entry.path}: exists again`] }
      if (!entry.backup || !at(entry.backup)?.isFile()) return { plan: null, kept: [`${entry.path}: its backup ${entry.backup} is gone, nothing to put back`] }
      return { plan: { kind: 'restore', scope: entry.scope, path: entry.path, source: entry.backup, mode: entry.mode, exists: false }, kept: [] }
    }
    if (!now) return { plan: null, kept: [`${entry.path}: already gone`] }
    if (!now.isFile() || sha256(readFileSync(entry.path)) !== entry.sha256) return { plan: null, kept: [`${entry.path}: edited since, kept`] }
    return { plan: { kind: 'remove', scope: entry.scope, path: entry.path, exists: true }, kept: [] }
  }
  // A link is not followed: its change is reversed against what it points to, for the person to make.
  if (at(entry.path)?.isSymbolicLink() && !at(entry.path, true)) {
    return { plan: null, kept: [`${entry.path} is a link to ${readlinkSync(entry.path)}, which does not exist; not followed, nothing to put back`] }
  }
  const current = at(entry.path) ? JSON.parse(readFileSync(entry.path, 'utf8')) : {}
  const parts = entry.changes.map((c) => reverse(c, current))
  const ops = parts.flatMap((p) => p.ops)
  return { plan: ops.length ? planOps(entry.path, entry.scope, ops) : null, kept: parts.flatMap((p) => p.kept) }
}

export function describePlan(plan) {
  if (plan.kind === 'link') {
    const to = plan.dangling ? `${plan.target}, which does not exist` : plan.target
    const where = plan.dangling ? 'the file it should point to' : plan.target
    const what = plan.changes.map(describeChange).join('\n') || '(no change)'
    return `${plan.path} is a link to ${to}; not followed. Make this change in ${where} by hand, or replace the link with a plain file and run this again:\n${what}`
  }
  if (plan.kind === 'remove') return `${plan.path}: delete the file tokendoctor wrote (a backup is kept)`
  if (plan.kind === 'restore') return `${plan.path}: put back from ${plan.source}`
  if (plan.kind === 'template' || plan.kind === 'script') {
    const what = plan.kind === 'script' ? 'new executable script' : 'new agent file from the template'
    return plan.exists ? `${plan.path}: already exists, will not overwrite` : `${plan.path}: ${what}`
  }
  const diff = plan.drops ? plan.drops.join('\n') : diffLines(plan.normalized, plan.after)
  const note = plan.exists && plan.before !== plan.normalized ? '\n(the file will also be re-indented as 2-space JSON)' : ''
  return `${plan.path}${plan.exists ? '' : ' (new file)'}\n${diff || '(no change)'}${note}`
}

function journal(entry) {
  mkdirSync(dirname(journalPath()), { recursive: true })
  // JSON drops an undefined value: a key absent from a change was unset there.
  appendFileSync(journalPath(), JSON.stringify(entry) + '\n')
}

// Writes a plan and journals it. A file it replaces or deletes is copied to
// <file>.tokendoctor-<timestamp>.bak first. A symlink at the target is never written through.
export function writePlan(plan, now = new Date()) {
  const { entry, ...result } = put(plan, now)
  if (entry) journal(entry)
  return result
}

/**
 * Writes the plans of one fix, or of one undo, and journals them as one entry, so that undo takes
 * them back together; one change alone is journalled as writePlan does. All or nothing (T7): when a
 * part fails, the parts already written are taken back and the error names the part; what cannot be
 * taken back is journalled, so the journal always says what is on disk.
 */
export function writePlans(plans, now = new Date()) {
  const results = []
  for (const plan of plans) {
    try {
      results.push(put(plan, now))
    } catch (err) {
      const left = results.flatMap((r, i) => (r.written && !takeBack(plans[i], r) ? [r] : []))
      journalAll(left, now)
      const after = left.length
        ? `${left.map((r) => r.entry?.path ?? 'a file').join(' and ')} could not be taken back and are journalled for tokendoctor-undo`
        : 'nothing was changed'
      throw new Error(`${plan.path}: ${err.message}; ${after}`, { cause: err })
    }
  }
  journalAll(results, now)
  return results.map(({ entry: _, ...result }) => result)
}

function journalAll(results, now) {
  const entries = results.flatMap((r) => (r.entry ? [r.entry] : []))
  if (entries.length === 1) journal(entries[0])
  if (entries.length > 1) journal({ at: now.toISOString(), scope: entries[0].scope, kind: 'group', parts: entries, changes: [] })
}

// Reverses one part put() wrote, from its backup or by deleting what it created; false if it could not.
function takeBack(plan, result) {
  try {
    if (plan.kind === 'remove') {
      writeFileSync(plan.path, readFileSync(result.backup), { flag: 'wx' })
      chmodSync(plan.path, result.entry.mode)
    } else if (plan.kind === 'settings' && result.backup) writeFileSync(plan.path, readFileSync(result.backup))
    else unlinkSync(plan.path)
    return true
  } catch {
    return false
  }
}

// Writes one plan; returns what to journal for it, if anything.
function put(plan, now) {
  const found = at(plan.path)
  if (found?.isSymbolicLink() || plan.kind === 'link') return { written: false, reason: 'symlink' }
  if ((plan.kind === 'template' || plan.kind === 'script' || plan.kind === 'restore') && found) return { written: false, reason: 'exists' }
  if (plan.kind === 'settings' && plan.normalized === plan.after) return { written: false, reason: 'no change' }
  const stamp = now.toISOString()
  const backup = found ? `${plan.path}.tokendoctor-${stamp.replace(/[:.]/g, '-')}.bak` : null
  mkdirSync(dirname(plan.path), { recursive: true })
  if (backup) copyFileSync(plan.path, backup)
  const base = { at: stamp, path: plan.path, scope: plan.scope, backup }
  if (plan.kind === 'settings') {
    writeFileSync(plan.path, plan.after, { flag: found ? 'w' : 'wx' })
    return { written: true, backup, entry: plan.changes.length ? { ...base, changes: plan.changes } : null }
  }
  if (plan.kind === 'remove') {
    const mode = found.mode & 0o777
    unlinkSync(plan.path)
    return { written: true, backup, entry: { ...base, kind: 'file', action: 'removed', mode, changes: [] } }
  }
  // 'wx' fails rather than follow anything created at the path since the check above.
  const bytes = readFileSync(plan.source)
  writeFileSync(plan.path, bytes, { flag: 'wx', mode: plan.kind === 'script' ? 0o755 : (plan.mode ?? 0o644) })
  if (plan.kind === 'script') chmodSync(plan.path, 0o755)
  return { written: true, backup, entry: { ...base, kind: 'file', action: 'wrote', sha256: sha256(bytes), changes: [] } }
}
