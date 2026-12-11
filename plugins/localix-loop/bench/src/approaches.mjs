// The approaches compared in the chain, each as Claude Code is run for it: the plugins it loads,
// how a person's words are put to it, and how to tell from a round's transcript whether it ended
// by declaring the work done. Every approach gets the same model, tools, words and budget.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const RALPH_DIR = join(ROOT, 'bench', '.cache', 'claude-plugins-official', 'plugins', 'ralph-loop')

/** The final assistant text of a stream-json transcript. */
function lastText(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const blocks = messages[i].type === 'assistant' ? messages[i].message?.content ?? [] : []
    const texts = blocks.filter((b) => b.type === 'text').map((b) => b.text)
    if (texts.length) return texts.join('\n')
  }
  return ''
}

/** The `/goal` evaluator's verdicts in a saved session transcript, oldest first. */
function goalVerdicts(session) {
  const projects = join(homedir(), '.claude', 'projects')
  for (const dir of existsSync(projects) ? readdirSync(projects) : []) {
    const file = join(projects, dir, `${session}.jsonl`)
    if (!existsSync(file)) continue
    return readFileSync(file, 'utf8').split('\n').flatMap((line) => {
      try {
        const entry = JSON.parse(line)
        return entry.attachment?.type === 'goal_status' && !entry.attachment.sentinel ? [entry.attachment] : []
      } catch {
        return []
      }
    })
  }
  return []
}

/** The newest localix-loop state in a work folder, and how many loops have run there. */
function loops(work) {
  const dir = join(work, '.git', 'localix-loop', 'loops')
  // A folder with no state is a start that failed (older versions left one behind): no loop ran.
  const ids = existsSync(dir) ? readdirSync(dir).filter((id) => existsSync(join(dir, id, 'state.json'))).sort() : []
  const state = ids.length ? JSON.parse(readFileSync(join(dir, ids.at(-1), 'state.json'), 'utf8')) : undefined
  return { count: ids.length, state }
}

/**
 * ralph-loop's setup script takes its arguments through an unquoted shell expansion: characters a
 * shell reads are dropped, a word starting with `-` would be an option, and `**` would expand.
 */
const ralphText = (text) => text.replace(/[()`'"<>|&;$\\*]/g, '').replace(/(^|\s)-(\S)/g, '$1$2').replace(/\s+/g, ' ')

export const APPROACHES = {
  plain: {
    label: 'one prompt',
    pluginDirs: () => [],
    wrap: (text) => `${text} Work until it is done, then say so.`,
    // The turn ends when the agent says it is done: that is its claim.
    claimed: (round) => ({ claimed: !round.timedOut, evidence: 'ended its turn' }),
  },
  'ralph-loop': {
    label: 'ralph-loop',
    pluginDirs: () => [RALPH_DIR],
    wrap: (text, { iterations }) => `/ralph-loop:ralph-loop ${ralphText(text)} When it is all done, output the promise DONE. --max-iterations ${iterations} --completion-promise DONE`,
    claimed: (round) => {
      const promised = /<promise>\s*DONE\s*<\/promise>/.test(lastText(round.messages))
      return { claimed: promised, evidence: promised ? 'promised DONE' : 'no promise' }
    },
  },
  goal: {
    label: '/goal',
    pluginDirs: () => [],
    before: (work, session) => ({ verdicts: session ? goalVerdicts(session).length : 0 }),
    wrap: (text, { iterations }) => `/goal ${text} The goal is met when the app does all of it; or stop after ${iterations} turns.`,
    claimed: (round, before) => {
      const verdicts = round.session ? goalVerdicts(round.session) : []
      const last = verdicts.length > before.verdicts ? verdicts.at(-1) : undefined
      return { claimed: last?.met === true, evidence: last ? `${last.met ? 'judged met' : 'not met'}: ${String(last.reason ?? '').slice(0, 140)}` : 'no verdict' }
    },
  },
  'localix-loop': {
    label: 'localix-loop',
    ours: true,
    pluginDirs: () => [ROOT],
    before: (work) => ({ loops: loops(work).count }),
    wrap: (text, { iterations }) => `/localix-loop:start ${text} Start right away without asking me anything, with a budget of ${iterations} iterations.`,
    // Done is the judge's verdict in the newest loop's state, if this round started one.
    claimed: (round, before, work) => {
      const { count, state } = loops(work)
      if (count <= before.loops) return { claimed: false, evidence: 'no loop started' }
      return { claimed: state.status === 'done', evidence: `${state.status}: ${state.stopReason ?? ''}`.slice(0, 200), iterations: state.iteration }
    },
  },
}

export const APPROACH_NAMES = Object.keys(APPROACHES)
