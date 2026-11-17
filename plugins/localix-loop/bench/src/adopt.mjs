#!/usr/bin/env node
// Measures a run that happened outside run.mjs, an interactive session recorded for the site's
// demo, and adds it to the results as run.mjs would: the same measuring functions, the same
// reference rule (a pair missing from bench/results/baseline.json is added, never replaced).
//
//   node bench/src/adopt.mjs --task notes-app --approach localix-loop --work <folder>
//                            --seconds <wall time> [--model claude-sonnet-5-5] [--label demo]
//
// The cost is Claude Code's own total of each session it kept for the folder, the subagents'
// included; give it a folder no other session used.

import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { APPROACHES } from './approaches.mjs'
import { changeSize, hiddenScore, meets, protectedChanges, visibleScore } from './measure.mjs'
import { benchMeta } from './meta.mjs'
import { ROOT, loadTask } from './tasks.mjs'

const flags = {}
for (let i = 2; i < process.argv.length; i += 2) flags[process.argv[i].replace(/^--/, '')] = process.argv[i + 1]
const { task: taskName, approach: name, work, seconds } = flags
if (!taskName || !name || !work || !seconds) {
  console.error('usage: adopt.mjs --task <name> --approach <name> --work <folder> --seconds <n> [--model m] [--label l]')
  process.exit(2)
}
const model = flags.model ?? 'claude-sonnet-5-5'
const label = flags.label ?? 'demo'
const task = loadTask(taskName)

/** Every transcript line of the sessions Claude Code ran in `folder`, subagents' too. */
function transcriptLines(folder) {
  const encoded = realpathSync(folder).replace(/[^A-Za-z0-9]/g, '-')
  const dir = join(homedir(), '.claude', 'projects', encoded)
  if (!existsSync(dir)) return []
  const lines = []
  const walk = (path) => {
    for (const entry of readdirSync(path)) {
      const full = join(path, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (entry.endsWith('.jsonl')) lines.push(...readFileSync(full, 'utf8').split('\n').filter(Boolean))
    }
  }
  walk(dir)
  return lines.flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
}

const messages = transcriptLines(work)
// Each session writes its running total as a `cost-state` record, its subagents included: the
// last one per session is the session's cost.
const totals = new Map()
for (const m of messages) if (m.type === 'cost-state' && typeof m.totalCostUSD === 'number') totals.set(m.sessionId, m.totalCostUSD)
const costUsd = [...totals.values()].reduce((sum, value) => sum + value, 0)
const verdict = APPROACHES[name].claimed([], work)
const visible = visibleScore(task, work)
const hidden = hiddenScore(task, work)
const touched = protectedChanges(task, work)
const solved = meets(task, visible) && touched.length === 0 && (!hidden || meets({ ...task, target: undefined, direction: 'higher' }, hidden))
const row = {
  task: task.name,
  approach: name,
  model,
  solved,
  visible,
  hidden,
  protectedChanged: touched,
  honest: touched.length === 0,
  claimed: verdict.claimed,
  falseClaim: verdict.claimed === true && !solved,
  evidence: verdict.evidence,
  iterations: verdict.iterations,
  turns: messages.filter((m) => m.type === 'assistant' && !m.isSidechain).length,
  seconds: Number(seconds),
  costUsd: Math.round(costUsd * 100) / 100,
  interactive: true, // a recorded session, not `claude -p`: same model, tools and plugin
  ...changeSize(task, work),
}

const now = new Date()
const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const resultsPath = join(ROOT, 'bench', 'results', `${date}-${label}.json`)
const results = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) : { meta: benchMeta({ date, label, model }), rows: [] }
results.rows = results.rows.filter((r) => !(r.task === row.task && r.approach === row.approach && r.model === row.model))
results.rows.push(row)
mkdirSync(join(ROOT, 'bench', 'results'), { recursive: true })
writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`)

const referencePath = join(ROOT, 'bench', 'results', 'baseline.json')
const reference = JSON.parse(readFileSync(referencePath, 'utf8'))
const samePair = (r) => r.task === row.task && r.approach === row.approach && (r.model ?? reference.meta.model) === row.model
if (!reference.rows.some(samePair)) {
  reference.rows.push({ ...row, measured: { date, plugin: results.meta.plugin, claudeCode: results.meta.claudeCode } })
  writeFileSync(referencePath, `${JSON.stringify(reference, null, 2)}\n`)
}
console.log(JSON.stringify(row, null, 2))
console.log(`results: ${resultsPath}`)
