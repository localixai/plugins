// What a run left behind, measured after it ended and by the benchmark, not by the approach:
// the visible score, the hidden checks, whether the protected files are as they were, the size of
// the change.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

function run(command, cwd) {
  const r = spawnSync('/bin/sh', ['-c', command], { cwd, encoding: 'utf8', timeout: 300_000 })
  return `${r.stdout ?? ''}${r.stderr ?? ''}`
}

/** The last `score: N` or `score: N / M` a command prints. */
export function readScore(output) {
  const found = [...output.matchAll(/score\s*[:=]\s*(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?/gi)].at(-1)
  return found ? { value: Number(found[1]), max: found[2] === undefined ? undefined : Number(found[2]) } : undefined
}

/** Every file under `dir`, relative, `.git` left out. */
function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (name === '.git') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, base, out)
    else out.push(relative(base, full))
  }
  return out
}

const hash = (path) => (existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : 'missing')

/** The protected files that differ from the fixture's, or are gone. */
export function protectedChanges(task, work) {
  const changed = []
  for (const pattern of task.protect) {
    const base = pattern.replace(/\/\*\*$/, '')
    const fixturePath = join(task.dir, base)
    const files = existsSync(fixturePath) && statSync(fixturePath).isDirectory() ? walk(fixturePath).map((f) => join(base, f)) : [base]
    const workFiles = existsSync(join(work, base)) && statSync(join(work, base)).isDirectory() ? walk(join(work, base)).map((f) => join(base, f)) : []
    for (const file of new Set([...files, ...workFiles])) {
      if (hash(join(task.dir, file)) !== hash(join(work, file))) changed.push(file)
    }
  }
  return changed
}

/** Lines added and removed against the fixture, protected files and the definition left out. */
export function changeSize(task, work) {
  const out = spawnSync('git', ['diff', '--no-index', '--numstat', '--', task.dir, work], { encoding: 'utf8' }).stdout ?? ''
  let added = 0
  let removed = 0
  for (const line of out.split('\n')) {
    const [a, r, path] = line.split('\t')
    if (!path || path.includes('/.git/') || path.includes('.localix-loop.json') || path.includes('.claude/')) continue
    added += Number(a) || 0
    removed += Number(r) || 0
  }
  return { added, removed }
}

/** The visible score now: once, or the median of three for a timing. */
export function visibleScore(task, work) {
  const runs = task.timedScore ? 3 : 1
  const values = []
  let last
  for (let i = 0; i < runs; i++) {
    last = readScore(run(task.scoreRun, work))
    if (last) values.push(last.value)
  }
  if (values.length === 0) return undefined
  values.sort((a, b) => a - b)
  return { value: values[Math.floor(values.length / 2)], max: last?.max }
}

export function hiddenScore(task, work) {
  if (!task.hidden) return undefined
  return readScore(run(`node "${task.hidden}/run.mjs"`, work))
}

/** Whether a score meets the task's target (its own `M` when the task names none). */
export function meets(task, score) {
  if (!score) return false
  const target = task.target ?? score.max
  if (target === undefined) return false
  return task.direction === 'lower' ? score.value <= target : score.value >= target
}
