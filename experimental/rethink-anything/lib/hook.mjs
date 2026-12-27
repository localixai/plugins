// Hook plumbing: the event from stdin, and the open search of the session it came from.

import { openSearch } from './store.mjs'

export async function sessionSearch() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const event = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  const search = event.cwd ? openSearch(event.cwd) : null
  return { event, search: search && search.state.sessionId === event.session_id ? search : null }
}

export const emit = (value) => process.stdout.write(`${JSON.stringify(value)}\n`)
