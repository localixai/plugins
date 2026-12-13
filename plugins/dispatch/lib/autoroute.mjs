// The routing the main session does by itself: before it starts a fresh subagent (the Agent tool),
// this decides whether to stop the call and point it at an agent that already did the work, or at
// the queue when enough agents are at work. Pure: the call, the ranked candidates and the session's
// state in, a decision out. The model still chooses (D2): a call it repeats after a stop goes
// through, so a stop costs one repeated call when no candidate fits.
import { createHash } from 'node:crypto'
import { clip } from './text.mjs'

/** Agent types that must start fresh: searches, plans, reviews and checks are not anchored on old work. */
const FRESH_TYPES = /explore|plan|review|guide|check|analy|hunter|statusline|fork|examiner/i

/** Agent types that can take any work, so a past main session can stand in for them. */
const GENERAL = new Set(['', 'general-purpose'])

// The same work: at least this many of the brief's rarest words in what the agent was asked or
// reported, or a write to a file the brief names that few other transcripts wrote.
const MIN_TASK_WORDS = 3

/** The paths a brief names: what the new agent will touch. */
export function pathsIn(text) {
  const out = new Set()
  for (const m of String(text).matchAll(/(?:[\w.-]+\/)+[\w.-]+\.[a-z]{1,5}\b/g)) out.add(m[0].replace(/^\.\//, ''))
  return [...out].slice(0, 20)
}

/** The key of one Agent call: the same call repeated is the model's answer to a stop. */
export const callKey = (input) => createHash('sha256').update(`${input.subagent_type || ''}\n${input.description || ''}\n${input.prompt || ''}`).digest('hex').slice(0, 16)

/** Whether a candidate can take this call's work. */
function fits(c, type) {
  if (c.busy === 'busy elsewhere' || c.where === 'peer') return false
  if (c.kind === 'main') return GENERAL.has(type)
  return (c.agentType || 'general-purpose') === (type || 'general-purpose')
}

/**
 * Whether a candidate did this work. Words anywhere in a long session are not enough (it talked
 * about everything); its own tasks must share the brief's rare words, or it wrote a rare file the
 * brief names.
 */
const strong = (c) => c.fileStrong || (c.tasks?.length ?? 0) >= MIN_TASK_WORDS

function candidateLine(c, i) {
  const status = c.where === 'sub' ? (c.busy ? 'this session, at work now' : 'this session, idle') : `${c.where === 'past' ? 'past session' : 'past subagent'}, ${c.age}`
  const why = [c.tasks?.length && `its tasks: ${c.tasks.slice(0, 5).join(', ')}`, ...c.files.filter((f) => !f.endsWith('(common)'))].filter(Boolean).join('; ')
  return `${i + 1}. ${c.id} (${status}, ${Math.round(c.context / 1000)}k ctx) "${clip(c.title, 70)}": ${why}\n   card: ${c.card}`
}

/**
 * The decision for an Agent call: { decision: 'allow' } or { decision: 'deny', reason, key }.
 * Takes { input (tool_input), inSubagent, state, candidates (rank()'s list, each with `card`,
 * `kind`, `agentType`), busy (Set), cmd (the command line to print), max, route, limit }, where
 * `route` and `limit` are the route_agents and limit_agents settings.
 */
export function decide({ input, inSubagent, state, candidates, busy, cmd, max = 2, route = true, limit = true }) {
  const type = input.subagent_type || ''
  const key = callKey(input)
  if (inSubagent || state.passed?.includes(key)) return { decision: 'allow', key }
  // Searches, plans, reviews, checks and forks start fresh and are never held (D4).
  if (FRESH_TYPES.test(type)) return { decision: 'allow', key }
  if (limit && busy.size >= max) {
    return {
      decision: 'deny',
      key,
      reason: [
        `dispatch: ${busy.size} agents are at work (${[...busy].join(', ')}), the most this session runs at once (${max}).`,
        `Queue this task instead: ${cmd} add "<the task in a line>" -p <P0-P3> --files <paths it touches>`,
        `It goes when an agent is free (\`${cmd} next\`). If it truly cannot wait, repeat this same Agent call and it will start.`,
      ].join('\n'),
    }
  }
  if (!route) return { decision: 'allow', key }
  const warm = candidates.filter((c) => fits(c, type) && strong(c)).slice(0, 3)
  if (!warm.length) return { decision: 'allow', key }
  const lines = [
    'dispatch: before starting a fresh agent, these already did this work and remember it:',
    ...warm.map(candidateLine),
    'Read a card if unsure. To hand the task to one:',
    `- this session's subagent: SendMessage to its id; if it is at work, \`${cmd} add "<task>" --to <id>\` queues it for that agent;`,
    `- a past one: \`${cmd} wake <id>\` copies it into this session, then SendMessage to the id it prints, with the task and what is new since.`,
    'If none of them fits, repeat this same Agent call and it will start fresh.',
  ]
  return { decision: 'deny', key, reason: lines.join('\n') }
}
