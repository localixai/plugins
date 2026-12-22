// The routing the main session does by itself: before it starts a fresh subagent (the Agent tool),
// this decides whether to stop the call and point it at an agent that already did the work, or at
// the queue when enough agents are at work. Pure: the call, the ranked candidates and the session's
// state in, a decision out. The model still chooses (D2): a call it repeats is not stopped for the
// same reason again, so a stop costs one repeated call when no candidate fits.
import { createHash } from 'node:crypto'
import { clip, words } from './text.mjs'

/** Agent types that must start fresh: searches, plans, reviews and checks are not anchored on old work. */
const FRESH_TYPES = /explore|plan|review|guide|check|analy|hunter|statusline|fork|examiner/i

/** Whether an agent of this type takes a place under the limit. */
export const takesPlace = (type) => !FRESH_TYPES.test(type ?? '')

/** Agent types that can take any work, so a past main session can stand in for them. */
const GENERAL = new Set(['', 'general-purpose'])

// The same work: at least this many of the brief's rarest words in what the agent was asked or
// reported, or a write to a file the brief names that few other transcripts wrote.
const MIN_TASK_WORDS = 3
// And it stands at the head of the ranking: further down, shared words are about other work.
const HEAD = 2
// Or one agent stands apart from every other: a brief often names no file and no rare word ("give the
// log command a --json option"), and the agent that wrote the command is still far ahead of the next.
const APART = 2.5
const APART_SCORE = 30 // a chance match scores 10 to 25 on a month of transcripts (bench/holds.mjs)
// And the two are called alike: in a new folder one agent stands far ahead for any task, by the folder's
// words alone (bench/live.mjs). A word with a digit is a ticket's or a run's number, on unlike tasks too.
const ALIKE = 2
const subject = (title) => new Set(words(title).filter((w) => !/\d/.test(w)))
const alike = (a, b) => [...subject(a)].filter((w) => subject(b).has(w)).length >= ALIKE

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

/**
 * The agents to point a call at, of the ranked `candidates`: those that did this work, in this folder.
 * `far`: it is one that only stands far ahead of the rest.
 */
function warmOf(candidates, { subagent_type: type = '', description }) {
  // An agent of another folder knows another copy of the code. Pointed at one, a model would not wake
  // it and stopped to ask the person (bench/value.mjs); `find` still lists it.
  const here = candidates.filter((c) => !c.away)
  const did = here.slice(0, HEAD).filter((c) => fits(c, type) && strong(c))
  if (did.length) return { agents: did, far: false }
  const top = here.find((c) => fits(c, type))
  // Against its own kind: a subagent's parent session holds the same brief and report, and follows it closely.
  const next = here.find((c) => c !== top && c.kind === top?.kind)
  const far = top && top.score >= APART_SCORE && top.score >= APART * (next?.score ?? 0) && alike(description, top.title)
  return { agents: far ? [top] : [], far: true }
}

function who(c) {
  const type = c.agentType || 'general-purpose'
  if (c.where === 'sub') return `this session's ${type} subagent, ${c.busy ? 'at work now' : 'idle'}`
  if (c.kind === 'main') return `a past session, ${c.age}`
  return `a ${type} subagent of a past session, ${c.age}`
}

function candidateLine(c, i) {
  const why = [...c.files.filter((f) => !f.endsWith('(common)')), c.tasks?.length && `its tasks: ${c.tasks.slice(0, 5).join(', ')}`].filter(Boolean).join('; ')
  return `${i + 1}. ${c.id}: ${who(c)}, ${Math.round(c.context / 1000)}k context, "${clip(c.title, 70)}". ${why}.`
}

// How to give the best candidate the task, in one line the model can follow as it is.
function handOver(c, cmd) {
  if (c.where === 'sub' && c.busy) return `${c.id} is at work now: \`${cmd} add "<the task in a line>" --to ${c.id}\` queues the task for it.`
  if (c.where === 'sub') return `SendMessage to ${c.id} with this same brief and what changed since.`
  return `run \`${cmd} wake ${c.id}\`, then SendMessage to the id it prints with this same brief and what changed since.`
}

/**
 * The decision for an Agent call: { decision: 'allow' } or { decision: 'deny', reason, notes }, where
 * `notes` are what this session has now been told, for the state's `passed`.
 * Takes { input (tool_input), inSubagent, state, candidates (rank()'s list, each with `kind` and
 * `agentType`), busy (Set), starting, cmd (the command line to print), max, route, limit }, where
 * `starting` counts the calls let through whose agents have not started yet, `route` is the
 * route_agents setting, and `limit` whether a limit holds here (limit_agents, or the session's own).
 */
export function decide({ input, inSubagent, state, candidates, busy, starting = 0, cmd, max = 2, route = true, limit = false }) {
  const type = input.subagent_type || ''
  const key = callKey(input)
  const told = (note) => state.passed?.includes(note)
  // Told of the queue and repeated: it cannot wait. Searches, plans, reviews, checks and forks start
  // fresh and are never held (D4).
  if (inSubagent || !takesPlace(type) || told(`queue ${key}`)) return { decision: 'allow' }
  // A search or a review on its way is not a worker: it takes no place (D4).
  const atWork = [...busy].filter((id) => takesPlace(state.workers?.[id]?.type))
  for (let i = 0; i < starting; i++) atWork.push('one just starting')
  if (limit && atWork.length >= max) {
    return {
      decision: 'deny',
      notes: [`queue ${key}`],
      reason: [
        `dispatch held this Agent call on purpose: ${atWork.length === 1 ? '1 agent is' : `${atWork.length} agents are`} at work (${atWork.join(', ')}), the most this session runs at once (${max}).`,
        `Queue this task instead: ${cmd} add "<the task in a line>" -p <P0-P3> --files <paths it touches>`,
        `It goes when an agent is free (\`${cmd} next\`). If it truly cannot wait, repeat this same Agent call and it will start.`,
      ].join('\n'),
    }
  }
  if (!route || told(`agent ${key}`)) return { decision: 'allow' }
  const { agents: warm, far } = warmOf(candidates, input)
  // One that is only far ahead is offered once a session, however many tasks are called like its own.
  if (!warm.length || (far && told(`offered ${warm[0].id}`))) return { decision: 'allow' }
  const lines = [
    `dispatch held this Agent call on purpose: ${warm.length > 1 ? 'these agents' : 'an agent'} already did this work and remember${warm.length > 1 ? '' : 's'} it (the files, the decisions, what it was told).`,
    ...warm.map(candidateLine),
    `\`${cmd} show <id>\` prints one's card: its tasks, last report and files.`,
    `Hand the task to 1 instead of a fresh agent: ${handOver(warm[0], cmd)}`,
    "It is the kind of agent you asked for, and its report comes back to you here. A past one is copied into this session; its own transcript is not changed.",
    'Only if the cards show other work: repeat this same Agent call, and a fresh agent starts. Either way go on by yourself: do not stop to ask the person.',
  ]
  return { decision: 'deny', notes: [`agent ${key}`, ...(far ? [`offered ${warm[0].id}`] : [])], reason: lines.join('\n') }
}
