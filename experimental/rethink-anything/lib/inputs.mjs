// The inputs of a race: a new one for every round, made by the original's code when it is asked for.

import { randomInt } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { inPlace, openLane, tidy } from './lanes.mjs'
import { fresh, run } from './run.mjs'

/** A command with its `{seed}` and `{scenario}` filled in. */
export const fill = (command, { seed, scenario }) => command.replaceAll('{seed}', String(seed)).replaceAll('{scenario}', scenario.name)

/** Whether a scenario's input depends on the seed. */
export const isDrawn = ({ prepare = '', run: command }) => /\{seed\}|RETHINK_SEED/.test(prepare + command)

export class Inputs {
  /** With `keep` they stay for several races on the same inputs. */
  constructor(search, { keep = false } = {}) {
    this.search = search
    this.keep = keep
    this.rounds = new Map()
    fresh(search.paths.inputs)
  }

  /**
   * The heats of round `n`, one a scenario: `{ scenario, seed, input, want, base, right }`. `input` is
   * the folder a run gets a copy of; `want` and `base` are the original's answer and measures, once it
   * was asked; `right` holds the answers known to be right. Round 0 is the unscored one. A scenario that
   * draws nothing has the same input in every round.
   */
  at(n) {
    if (!this.rounds.has(n)) {
      this.rounds.set(n, this.search.config.scenarios.map((scenario, index) => (n > 0 && !isDrawn(scenario) ? this.at(0)[index] : this.make(scenario, join(this.search.paths.inputs, String(n), String(index))))))
    }
    return this.rounds.get(n)
  }

  /** Round `n` is over. */
  used(n) {
    if (this.keep) return
    rmSync(join(this.search.paths.inputs, String(n)), { recursive: true, force: true })
    this.rounds.delete(n)
  }

  make(scenario, input) {
    const { search } = this
    const heat = { scenario, seed: randomInt(1, 2 ** 31), input: fresh(input), right: new Set() }
    if (!scenario.prepare) return heat
    const original = openLane(search, 'original')
    const made = inPlace(search, original, (cwd) => {
      const env = { RETHINK_INPUT: heat.input, RETHINK_SEED: String(heat.seed) }
      const done = run(fill(scenario.prepare, heat), { cwd, env, timeoutSec: search.config.timeoutSec, dir: join(search.paths.scratch, 'prepare'), pid: search.paths.pid })
      tidy(search, original, cwd)
      return done
    })
    if (!made.ok) throw new Error(`scenario ${scenario.name}: prepare failed (${made.why})\n${made.tail}`)
    return heat
  }
}
