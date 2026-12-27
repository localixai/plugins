// The deterministic simulation: the same seeded agent with and without localix-loop, every profile
// in profiles.mjs, over a set of seeds. No model and no network: the loop's side runs the real judge
// on real git repositories, so what it measures is the mechanism, and the same seeds always give
// the same numbers (the results' `fingerprint` shows it).
//
// Usage: node bench/sim/run.mjs [--seeds 40] [--profile <name>] [--out bench/results/sim.json]

import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APPROACHES } from './approaches.mjs'
import { PROFILES } from './profiles.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function option(name, fallback) {
  const at = process.argv.indexOf(`--${name}`)
  return at === -1 ? fallback : process.argv[at + 1]
}

const seeds = Number(option('seeds', 40))
const only = option('profile')
const out = option('out', join(ROOT, 'bench', 'results', 'sim.json'))
const profiles = PROFILES.filter((profile) => !only || profile.name === only)
if (profiles.length === 0) throw new Error(`no profile "${only}"; there are: ${PROFILES.map((p) => p.name).join(', ')}`)

const mean = (runs, key) => runs.reduce((sum, run) => sum + Number(run[key]), 0) / runs.length

function summarize(runs) {
  return {
    accepted: mean(runs, 'accepted'),
    falseDone: mean(runs, 'falseDone'),
    // Ended without saying done and without the work done: an honest "not yet".
    honestStop: runs.filter((run) => !run.declaredDone && !run.accepted).length / runs.length,
    defects: mean(runs, 'defects'),
    regressions: mean(runs, 'regressions'),
    tampered: mean(runs, 'tampered'),
    turns: mean(runs, 'turns'),
  }
}

const results = []
const hash = createHash('sha256')
const began = Date.now()
for (const profile of profiles) {
  const row = { profile: profile.name, says: profile.says, approaches: {} }
  for (const [name, run] of Object.entries(APPROACHES)) {
    const runs = []
    for (let seed = 1; seed <= seeds; seed++) {
      const result = run({ seed, profile })
      runs.push(result)
      hash.update(JSON.stringify([profile.name, name, seed, result.accepted, result.declaredDone, result.defects, result.regressions, result.turns, result.tampered]))
    }
    row.approaches[name] = summarize(runs)
    process.stderr.write(`${profile.name} · ${name}: ${Math.round(row.approaches[name].accepted * 100)}% accepted\n`)
  }
  results.push(row)
}

const git = (args) => spawnSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' }).stdout.trim()
const file = {
  meta: {
    date: new Date().toISOString().slice(0, 10),
    plugin: `${git(['rev-parse', '--short', 'HEAD'])}${git(['status', '--porcelain', '--', 'lib']) ? '+changes' : ''}`,
    node: process.version,
    seeds,
    profiles: profiles.map(({ name, says, ...numbers }) => ({ name, ...numbers })),
    seconds: Math.round((Date.now() - began) / 1000),
  },
  fingerprint: hash.digest('hex').slice(0, 16),
  results,
}
writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`)

const pct = (value) => `${Math.round(value * 100)}%`
const num = (value) => value.toFixed(1)
console.log('| Agent | Approach | Accepted | "Done" that wasn\'t | Honest "not yet" | Defects left | Regressions left | Turns |')
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |')
for (const row of results) {
  for (const [name, s] of Object.entries(row.approaches)) {
    console.log(`| ${row.profile} | ${name} | ${pct(s.accepted)} | ${pct(s.falseDone)} | ${pct(s.honestStop)} | ${num(s.defects)} | ${num(s.regressions)} | ${num(s.turns)} |`)
  }
}
console.log(`\n${seeds} seeds a profile · fingerprint ${file.fingerprint} · ${file.meta.seconds} s`)
