// Throwaway Claude Code configuration folders with transcripts shaped as Claude Code writes them.
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const tmp = (name = 'dispatch-') => mkdtempSync(join(tmpdir(), name))

let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const at = (min) => new Date(Date.UTC(2026, 11, 1, 10, min)).toISOString()

/** A person's prompt. */
export const human = (text, min = 0, extra = {}) => ({ type: 'user', uuid: uuid(), timestamp: at(min), cwd: '/work/app', origin: { kind: 'human' }, message: { role: 'user', content: text }, ...extra })

/** A subagent's first prompt (no origin) or a parent's follow-up (a coordinator meta row). */
export const brief = (text, min = 0) => ({ type: 'user', uuid: uuid(), timestamp: at(min), cwd: '/work/app', message: { role: 'user', content: text } })
export const followUp = (text, min = 0) => ({ type: 'user', uuid: uuid(), timestamp: at(min), isMeta: true, origin: { kind: 'coordinator' }, message: { role: 'user', content: `The coordinator sent a message while you were working:\n${text}` } })

/** An assistant turn: text and tool calls ([name, input]), with usage. */
export function said(text, tools = [], { min = 1, context = 1000, model = 'claude-opus-5-5' } = {}) {
  const content = [...(text ? [{ type: 'text', text }] : []), ...tools.map(([name, input], i) => ({ type: 'tool_use', id: `tu${n}${i}`, name, input }))]
  return { type: 'assistant', uuid: uuid(), timestamp: at(min), cwd: '/work/app', message: { model, role: 'assistant', content, usage: { input_tokens: 2, cache_read_input_tokens: context - 2, cache_creation_input_tokens: 0 } } }
}

export const toolResult = (min = 1) => ({ type: 'user', uuid: uuid(), timestamp: at(min), message: { role: 'user', content: [{ tool_use_id: 'x', type: 'tool_result', content: 'output '.repeat(50) }] } })
export const title = (t) => ({ type: 'custom-title', customTitle: t })
export const compact = (min = 2) => ({ type: 'system', subtype: 'compact_boundary', parentUuid: null, uuid: uuid(), timestamp: at(min) })
export const noise = () => ({ type: 'api-request', sessionId: 's', body: 'x'.repeat(200) })

const jsonl = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('')

/** A main session's transcript; returns its path. */
export function writeSession(cfg, project, sid, rows) {
  const dir = join(cfg, 'projects', project)
  mkdirSync(dir, { recursive: true })
  const path = join(dir, `${sid}.jsonl`)
  writeFileSync(path, jsonl(rows))
  return path
}

/** A subagent's transcript and meta file; returns its path. */
export function writeSub(cfg, project, sid, agent, rows, meta = { agentType: 'general-purpose', description: `agent ${agent}`, finished: true }) {
  const dir = join(cfg, 'projects', project, sid, 'subagents')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, `agent-${agent}.jsonl`)
  writeFileSync(path, jsonl(rows.map((r) => ({ ...r, isSidechain: true, agentId: agent }))))
  if (meta) writeFileSync(join(dir, `agent-${agent}.meta.json`), JSON.stringify(meta))
  return path
}

export const append = (path, rows) => appendFileSync(path, jsonl(rows))

// No test reads the person's own Claude Code settings: options come from a fresh folder.
process.env.CLAUDE_CONFIG_DIR = tmp('dispatch-config-')
for (const k of Object.keys(process.env)) if (k.startsWith('CLAUDE_PLUGIN_OPTION_')) delete process.env[k]
