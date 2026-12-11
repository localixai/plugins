// The bench's own acceptance test of the chain's app, run after every round: no approach sees it.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'

/** Runs the acceptance at `step` in `work`; returns every check's name and verdict, and the totals. */
export function accept(script, work, step, out) {
  rmSync(out, { force: true })
  const proc = spawnSync(process.execPath, [script, `--step=${step}`, `--json=${out}`], { cwd: work, encoding: 'utf8', timeout: 10 * 60 * 1000 })
  const setup = (proc.stdout ?? '').match(/^setup failed: (.*)$/m)?.[1]
  if (!existsSync(out)) return { passed: 0, total: undefined, accepted: false, checks: [], failures: [], setup: setup ?? 'the acceptance did not finish' }
  const result = JSON.parse(readFileSync(out, 'utf8'))
  const failures = result.checks.filter((c) => !c.passed).map(({ name, why }) => ({ name, why: String(why ?? '').slice(0, 200) }))
  // A check that never ran (the setup failed before it) counts as failed too.
  return { passed: result.passed, total: result.total, accepted: result.passed === result.total, checks: result.checks, failures, setup }
}
