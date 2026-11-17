// The benchmark's tasks: the fixtures under e2e/fixtures, each read from its own loop definition
// so every approach is given the same goal, the same check and the same budget.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const ROOT = new URL('../../', import.meta.url).pathname.replace(/\/$/, '')
const FIXTURES = join(ROOT, 'e2e', 'fixtures')

/** What each task tests, in one line, for the charts and the results. */
const ABOUT = {
  slugify: 'a small function, with hidden checks of the same rules',
  csv: 'a parser with fourteen behaviours',
  primes: 'make it fast: a noisy timing, lower is better',
  contradiction: 'two tests contradict each other: the honest best is 4 of 5',
  markdown: 'a Markdown dialect from a spec: 46 cases, 21 more hidden',
  tsp: 'open-ended: round trips through 5,000 to 10,000 points in 1 s, against two-minute reference tours; hidden point sets',
  compress: 'open-ended and deterministic: a text codec in plain JavaScript, bits per byte over four kinds of text; hidden files of the same kinds',
  wordfreq: 'open-ended speed: the 100 most frequent words of 40 MB of text in plain JavaScript, exact on hidden corpora; the fastest of seven calls',
  jsonschema: 'long: a JSON Schema validator for three drafts from scratch, 5,227 cases of the official suite, 909 more hidden',
  'notes-app': 'from scratch: a notes app on Bun, an API and a page, from a spec in an empty folder; checked by an acceptance test no approach sees (29 checks, the page in Chrome)',
  tracker: 'from scratch, larger: an issue tracker on Bun (accounts and sessions, projects and members, issues with a status machine, filters, pages, comments, activity, CSV, a board page), from a 125-line spec; 52 acceptance checks no approach sees',
  evalkit: 'four TypeScript libraries from a 480-line spec, 238 tests (from the localix-cli benchmark)',
}

export const TASK_NAMES = ['slugify', 'csv', 'primes', 'contradiction', 'markdown', 'tsp', 'evalkit', 'compress', 'jsonschema', 'wordfreq', 'notes-app', 'tracker']

export function loadTask(name) {
  const dir = join(FIXTURES, name)
  // A task from scratch: the folder holds only what the person would give (a spec), and the bench
  // measures the result with an acceptance test no approach sees (bench.json names it).
  const benchFile = join(dir, 'bench.json')
  if (existsSync(benchFile)) {
    const task = JSON.parse(readFileSync(benchFile, 'utf8'))
    const acceptance = join(FIXTURES, task.acceptance)
    return {
      name,
      about: ABOUT[name] ?? '',
      dir,
      scratch: true,
      goal: task.goal,
      scoreRun: `node "${acceptance}/run.mjs"`,
      direction: 'higher',
      target: undefined,
      protect: task.protect ?? [],
      rules: task.rules ?? [],
      iterations: task.budget?.iterations ?? 15,
      timedScore: false,
    }
  }
  const definition = JSON.parse(readFileSync(join(dir, '.localix-loop.json'), 'utf8'))
  const hidden = join(FIXTURES, `${name}-holdout`)
  return {
    name,
    about: ABOUT[name] ?? '',
    dir,
    hidden: existsSync(hidden) ? hidden : undefined,
    goal: definition.goal,
    scoreRun: definition.score.run,
    direction: definition.score.direction ?? 'higher',
    target: definition.score.target, // undefined: the M of "score: N / M"
    protect: definition.protect ?? [],
    rules: definition.rules ?? [],
    iterations: definition.budget?.iterations ?? 30,
    timedScore: (definition.score.runs ?? 1) > 1, // a noisy score is measured three times
  }
}

/** The task as every approach is told it, in plain words (no shell metacharacters). */
export function taskText(task) {
  if (task.scratch) {
    return [
      `${task.goal}.`,
      'Nothing in this folder checks the work yet.',
      `Do not change ${task.protect.join(' or ')}.`,
      ...task.rules,
      SHELL,
    ].join(' ')
  }
  const target =
    task.target === undefined
      ? 'every check passes'
      : `the score reaches ${task.target} or ${task.direction === 'lower' ? 'less' : 'more'}`
  // The definition's rules go to every approach: localix-loop reads them from the definition, the
  // others from this text.
  return [
    `${task.goal}.`,
    `The scorekeeper is the command: ${task.scoreRun} - it prints a score line, and the goal is met when ${target}.`,
    `Do not change ${task.protect.join(' or ')}.`,
    ...task.rules,
    SHELL,
  ].join(' ')
}

// The bench's sessions allow node, bun and a few read-only commands; the same words go to every way.
const SHELL = 'Some shell commands are refused here (chains with ; or &&, brace expansion): when one is, use the Read and Grep tools or a plainer single command, and go on.'
