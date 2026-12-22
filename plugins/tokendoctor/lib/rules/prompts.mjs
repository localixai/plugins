// Rules about what instructions tell Claude to do, read from the lines lib/prompts.mjs found in the
// files that load every session (instructionFiles) and in the subagents' own prompts (agents). Each
// pattern was written for older models; on current ones it spends more for no better work.
import { DOCS } from './common.mjs'

/** Every matched line of one kind, as `path:line "text"`, at most `max` of them. */
function where(s, kind, max = 6) {
  const files = [...s.instructionFiles, ...(s.agents?.user ?? []), ...(s.agents?.project ?? [])]
  const hits = files.flatMap((f) => (f.prompts ?? []).filter((p) => p.kind === kind).map((p) => `${f.path}:${p.line} "${p.text}"`))
  if (!hits.length) return null
  return hits.slice(0, max).join('; ') + (hits.length > max ? `; and ${hits.length - max} more` : '') + '. '
}

const rule = (id, kind, severity, title, why, doc) => ({
  id,
  run(s) {
    const lines = where(s, kind)
    return lines && { severity, title, detail: lines + why, doc }
  },
})

export const promptRules = [
  rule(
    'instruction-boosters', 'booster', 'info', 'Instructions shout in capitals',
    'Capitals such as IMPORTANT, MUST and NEVER were written to push older models to try harder. ' +
      'Current models follow a plain instruction, and read capitals as a push for more effort that is not ' +
      'tied to any task, so it is spent on every task. Say the rule plainly with the reason behind it. ' +
      'If work looks shallow, raise the effort level (`/effort`, `effortLevel`) before adding words.',
    DOCS.harness,
  ),
  rule(
    'instruction-verification-ritual', 'ritual', 'info', 'Instructions ask Claude to check its own work again',
    'Current models check their own work without being told. A general order to look again adds a pass ' +
      'to every task with no gain in accuracy. Keep the checks that name a criterion (a command that ' +
      'must pass, what "done" means) and have them run once, on the finished work.',
    DOCS.harness,
  ),
  rule(
    'instruction-scripted-reasoning', 'reasoning', 'warn', 'Instructions script how Claude should reason',
    'Current models think on their own, and thinking is billed as output. A script for reasoning ("think ' +
      'step by step", <thinking> tags, "write out your reasoning") adds output tokens for nothing, and on ' +
      'the newest models an order to write the reasoning out can get a request declined. Give the goal ' +
      'and what "done" means instead.',
    DOCS.harness,
  ),
  rule(
    'instruction-forced-delegation', 'delegation', 'info', 'Instructions order work handed to subagents',
    'A subagent starts from an empty context, and the main conversation often reads the same files again ' +
      'once it returns: /tokendoctor:sessions counts how often that happened in your sessions. Say when ' +
      'delegation pays (independent work in parallel, output too large to keep in the conversation) and ' +
      'let Claude decide, rather than ordering it for every task or by fixed roles.',
    DOCS.subagents,
  ),
  {
    id: 'prompt-audit-available',
    since: '2.1.283',
    run(s) {
      const found = s.instructionFiles.filter((f) => f.prompts?.length).length
      if (!found && !s.instructionFiles.some((f) => f.lines > 200)) return null
      return {
        severity: 'info',
        title: 'Claude Code can audit these instructions itself',
        detail:
          '`/doctor prompt-audit` audits your instructions with a model, so it reads what they mean; ' +
          'tokendoctor finds the patterns above by their words alone, with no model call. Run it ' +
          'after `claude update`, then /tokendoctor:sessions a week later to see what the change did to cost.',
        doc: DOCS.commands,
      }
    },
  },
]
