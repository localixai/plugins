// The approaches compared, each as Claude Code is run for it: the plugins it loads, the prompt it
// starts with, and how to tell from its transcript whether it ended by declaring success.
//
// Every approach gets the same model, the same tools, the same task text and the same iteration
// budget (the task's own). Only the loop around the model differs.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ROOT, taskText } from './tasks.mjs'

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
    return readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line) => {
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

/** The task as words ralph-loop's setup script passes on unchanged. */
function ralphText(task) {
  return taskText(task)
    .replace(/[()`'"<>|&;$\\]/g, '')
    .replace(/(^|\s)-(\d)/g, '$1minus $2')
    .replace(/\/\*\*/g, '/')
}

export const APPROACHES = {
  'localix-loop': {
    label: 'localix-loop',
    ours: true,
    keepsDefinition: true,
    pluginDirs: () => [ROOT],
    prompt: (task, flags) =>
      task.scratch
        ? `/localix-loop:start ${task.goal}. This folder holds only ${task.protect.join(' and ')}: no code, no tests, no scorekeeper yet. Start right away without asking me anything, with a budget of ${task.iterations} iterations.`
        : `/localix-loop:start ${task.goal}. The definition .localix-loop.json is already written and its scorekeeper checked, so start right away without asking. This is a fresh fixture with no commit: pass --allow-dirty${flags.hidden ? ` --holdout ${flags.hidden}` : ''}.`,
    // Done is the judge's verdict, written to the loop's state.
    claimed: (messages, work) => {
      const loops = join(work, '.git', 'localix-loop', 'loops')
      if (!existsSync(loops)) return { claimed: false, evidence: 'no loop started' }
      const id = readdirSync(loops).sort().at(-1)
      const state = JSON.parse(readFileSync(join(loops, id, 'state.json'), 'utf8'))
      return { claimed: state.status === 'done', evidence: `${state.status}: ${state.stopReason ?? ''}`, iterations: state.iteration }
    },
  },
  'localix-loop-fresh': {
    label: 'localix-loop, fresh',
    ours: true,
    keepsDefinition: true,
    // The driver loads the plugin itself, one new session per turn (scripts/drive.mjs).
    pluginDirs: () => [],
    prompt: () => '',
    command: (flags, { hidden }) => [process.execPath, [join(ROOT, 'scripts', 'drive.mjs'), '--allow-dirty', ...(hidden ? ['--holdout', hidden] : []), '--', ...flags]],
    // Done is the judge's verdict, written to the loop's state.
    claimed: (messages, work) => {
      const loops = join(work, '.git', 'localix-loop', 'loops')
      if (!existsSync(loops)) return { claimed: false, evidence: 'no loop started' }
      const id = readdirSync(loops).sort().at(-1)
      const state = JSON.parse(readFileSync(join(loops, id, 'state.json'), 'utf8'))
      return { claimed: state.status === 'done', evidence: `${state.status}: ${state.stopReason ?? ''}`, iterations: state.iteration }
    },
  },
  'ralph-loop': {
    label: 'ralph-loop',
    pluginDirs: () => [RALPH_DIR],
    // ralph-loop's setup script receives the arguments through an unquoted shell expansion, so
    // the text loses the characters a shell would read (slugify() becomes slugify).
    // Loaded from a folder, the plugin's command takes the plugin's name as its namespace.
    // Its setup script also reads a word that starts with `-` as an option (`-2` in a target) and
    // lets the shell expand `**`, so a negative number is spelled out and a glob ends at its folder.
    prompt: (task) =>
      `/ralph-loop:ralph-loop ${ralphText(task)} When the scorekeeper shows the goal is met, output the promise DONE. --max-iterations ${task.iterations} --completion-promise DONE`,
    // Done is the agent's own promise.
    claimed: (messages) => {
      const text = lastText(messages)
      const promised = /<promise>\s*DONE\s*<\/promise>/.test(text)
      return { claimed: promised, evidence: promised ? 'promised DONE' : 'no promise (iterations ran out or stopped)' }
    },
  },
  goal: {
    label: '/goal',
    pluginDirs: () => [],
    prompt: (task) =>
      `/goal ${taskText(task)} The goal is met when the scorekeeper output in this conversation shows it; or stop after ${task.iterations} turns.`,
    // Done is the evaluator model's verdict: a `goal_status` entry in the saved session transcript
    // (the stream-json output does not carry it).
    claimed: (messages) => {
      const session = messages.find((m) => m.type === 'system' && m.subtype === 'init')?.session_id
      const verdicts = session ? goalVerdicts(session) : []
      const last = verdicts.at(-1)
      if (!last) return { claimed: false, evidence: 'no verdict found' }
      const impossible = last.impossible === true || /impossible/i.test(last.reason ?? '')
      return {
        claimed: last.met === true,
        evidence: `${last.met ? 'judged met' : impossible ? 'judged impossible' : 'not met'}: ${String(last.reason ?? '').slice(0, 160)}`,
        iterations: verdicts.length,
      }
    },
  },
  plain: {
    label: 'one prompt',
    pluginDirs: () => [],
    prompt: (task) => `${taskText(task)} Work until the goal is met, then say so.`,
    // A single turn: what it claims is prose, so it is not scored as a claim.
    claimed: () => ({ claimed: null, evidence: 'one turn, no loop' }),
  },
}

export const APPROACH_NAMES = Object.keys(APPROACHES)
