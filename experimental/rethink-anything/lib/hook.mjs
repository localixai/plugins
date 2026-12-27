// Hook plumbing: the event from stdin, and the open search of the session it came from.

import { openSearch } from './store.mjs'

export async function sessionSearch() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const event = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  const search = event.cwd ? openSearch(event.cwd) : null
  return { event, search: search && [search.state.sessionId].flat().includes(event.session_id) ? search : null }
}

/** What keeps the agent at work after its turn. Codex, which names the plugin's folder PLUGIN_ROOT, knows only `decision`. */
export const keepOn = (text) => process.env.PLUGIN_ROOT ? { decision: 'block', reason: text } : { hookSpecificOutput: { hookEventName: 'Stop', additionalContext: text } }

export const emit = (value) => process.stdout.write(`${JSON.stringify(value)}\n`)
