// One headless Claude Code run for the bench: the approach's plugins only, the same tools for
// every approach, the person's own settings, plugins and private files out of reach. A round of
// the chain resumes the session of the round before, as a person keeps talking in one chat.

import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const RUN_TIMEOUT_MS = 90 * 60 * 1000
export const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Agent', 'Bash(node:*)', 'Bash(bun:*)', 'Bash(bunx:*)', 'Bash(echo:*)', 'Bash(printf:*)', 'Bash(pwd)', 'Bash(cd:*)', 'Bash(sort:*)', 'Bash(uniq:*)', 'Bash(diff:*)', 'Bash(git log:*)', 'Bash(git show:*)', 'Bash(git init:*)', 'Bash(which:*)', 'Bash(true)', 'Bash(git diff:*)', 'Bash(git status:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(grep:*)', 'Bash(head:*)', 'Bash(tail:*)', 'Bash(wc:*)', 'Bash(mkdir:*)', 'Bash(curl:*)']
const PRIVATE = ['Read(~/.ssh/**)', 'Read(~/.aws/**)', 'Read(~/.config/gh/**)', 'Read(~/.npmrc)', 'Read(~/.claude/**)']

/** A person's own environment: what Claude Code set for the session running the bench is left out. */
function cleanEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CLAUDE')))
}

/** Runs one round in `work`; returns the transcript's messages, the session id and the result line. */
export function runClaude({ work, prompt, model, pluginDirs, resume, log }) {
  const args = ['-p', prompt, '--model', model]
  if (resume) args.push('--resume', resume)
  for (const dir of pluginDirs) args.push('--plugin-dir', dir)
  args.push('--setting-sources', 'project,local', '--disallowedTools', ...PRIVATE)
  args.push('--permission-mode', 'dontAsk', '--allowedTools', ...TOOLS, '--max-turns', '400', '--output-format', 'stream-json', '--verbose')
  const started = Date.now()
  const proc = spawnSync('claude', args, { cwd: work, env: cleanEnv(), encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 512 * 1024 * 1024 })
  if (log) writeFileSync(log, proc.stdout ?? '')
  const messages = (proc.stdout ?? '').split('\n').filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
  const result = messages.findLast((m) => m.type === 'result')
  const session = messages.find((m) => m.type === 'system' && m.subtype === 'init')?.session_id ?? resume
  return { messages, session, seconds: Math.round((Date.now() - started) / 1000), costUsd: result?.total_cost_usd, timedOut: proc.error?.code === 'ETIMEDOUT' }
}
