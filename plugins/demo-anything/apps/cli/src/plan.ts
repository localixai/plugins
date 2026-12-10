/**
 * `demo-anything plan`: a scenario written by headless Claude for someone with no agent at hand. Claude
 * gets the goal, the page's accessibility tree and the skill's description of the format; the
 * answer is parsed and checked, and a failure (with the page's tree at that moment) goes back
 * for a fix, twice at most.
 */
import type { Scenario } from '@demo/contracts'
import { parseScenario } from '@demo/core'

import SKILL from '../../../skills/demo/SKILL.md' with { type: 'text' }

import { spawnText, write } from './sys.ts'
import { checkWeb, inspectWeb } from './web.ts'

const ROUNDS = 3

export interface PlanResult {
  readonly path: string
  readonly checked: boolean
  readonly rounds: number
  readonly ms: number
  readonly problems: readonly string[]
}

const ask = async (prompt: string): Promise<string> => {
  const args = ['-p', '--model', 'sonnet', '--output-format', 'text']
  const { code, out, err } = await spawnText('claude', args, prompt)
  if (code !== 0) throw new Error(`claude -p failed (${code}): ${err}`)
  return out
}

/** The JSON object in an answer, fenced or not. */
const jsonOf = (answer: string): unknown => {
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  if (start < 0 || end < start) return undefined
  try {
    return JSON.parse(answer.slice(start, end + 1))
  } catch {
    return undefined
  }
}

/** The skill's text from one heading to the next named one: the parts a scenario's writer needs. */
const section = (from: string, to: string): string =>
  SKILL.slice(SKILL.indexOf(from), SKILL.indexOf(to) < 0 ? undefined : SKILL.indexOf(to))

const firstPrompt = async (url: string, goal: string): Promise<string> => {
  const skill = [
    section('## The scenario', '## Twin targets'),
    section('## What a good', '## One'),
  ].join('\n')
  const tree = await inspectWeb(url, { width: 1280, height: 720, scale: 1 })
  return [
    'You write a demo.json scenario for the demo CLI. The format, from its manual:',
    skill,
    `The app is at ${url}. Its accessibility tree right now:`,
    tree,
    `The goal of the film: ${goal}`,
    `Use "url": "${url}". Answer with the JSON object only, no prose, no code fence.`,
  ].join('\n\n')
}

/** Checks a parsed scenario; the problems a fix needs, or none. */
const verify = async (raw: unknown): Promise<{ scenario?: Scenario; problems: string[] }> => {
  const parsed = parseScenario(raw)
  if (!parsed.ok) return { problems: [...parsed.error] }
  const { results, warnings, aria } = await checkWeb(parsed.value)
  const failed = results.find((r) => r.error)
  if (!failed) return { scenario: parsed.value, problems: [...warnings] }
  return {
    problems: [
      `step ${failed.index} (${failed.step}) failed: ${failed.error}`,
      `The page at that moment:\n${aria ?? ''}`,
    ],
  }
}

export const planScenario = async (
  url: string,
  goal: string,
  path: string,
): Promise<PlanResult> => {
  const started = performance.now()
  let prompt = await firstPrompt(url, goal)
  let problems: string[] = []
  for (let round = 1; round <= ROUNDS; round++) {
    const answer = await ask(prompt)
    const raw = jsonOf(answer)
    const result =
      raw === undefined ? { problems: ['the answer held no JSON object'] } : await verify(raw)
    problems = result.problems
    if (raw !== undefined) await write(path, `${JSON.stringify(raw, null, 2)}\n`)
    if (result.scenario) {
      const ms = Math.round(performance.now() - started)
      return { path, checked: true, rounds: round, ms, problems }
    }
    prompt = [
      prompt,
      `Your answer:\n${answer}`,
      `demo-anything check found:\n${problems.join('\n')}`,
      'Fix the scenario. Answer with the whole corrected JSON object only.',
    ].join('\n\n')
  }
  return {
    path,
    checked: false,
    rounds: ROUNDS,
    ms: Math.round(performance.now() - started),
    problems,
  }
}
