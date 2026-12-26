// Traps: inputs on which a version answered wrong. Every later version meets them before it is
// raced, so a mended mistake is known to be mended, and not only to have missed the draw.

import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answerOf } from './answers.mjs'
import { askOriginal, Disqualified, judge, once } from './race.mjs'
import { fresh } from './run.mjs'

const MOST = 5

/** Keeps the input of a heat and the original's answer to it; the newest five stay. */
export function keepTrap(search, heat) {
  if (heat.trap) return
  askOriginal(search, heat)
  const { paths, state } = search
  const n = (state.traps.at(-1)?.n ?? 0) + 1
  const home = fresh(join(paths.traps, String(n)))
  cpSync(heat.input, join(home, 'input'), { recursive: true })
  writeFileSync(join(home, 'want.json'), JSON.stringify({ stdout: heat.want.stdout, files: heat.want.files }))
  state.traps.push({ n, scenario: heat.scenario.name, seed: heat.seed })
  while (state.traps.length > MOST) rmSync(join(paths.traps, String(state.traps.shift().n)), { recursive: true, force: true })
}

/** Asks the version in `lane` every trap; throws `Disqualified` at the first wrong answer. */
export function askTraps(search, lane) {
  const { config, paths, state } = search
  for (const { n, scenario, seed } of state.traps) {
    const home = join(paths.traps, String(n))
    const heat = {
      scenario: config.scenarios.find((item) => item.name === scenario),
      seed,
      input: join(home, 'input'),
      want: answerOf(JSON.parse(readFileSync(join(home, 'want.json'), 'utf8')), config),
      right: new Set(),
      trap: true,
    }
    const wrong = judge(search, heat, once(search, lane, heat).answer)
    if (wrong) throw new Disqualified(lane, heat, wrong, 'answer')
  }
}
