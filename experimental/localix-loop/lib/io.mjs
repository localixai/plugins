// Hook plumbing: read the event from stdin, find the repository, print the answer.

import { toplevel } from './git.mjs'

export async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

/** Prints one JSON object as the hook's whole stdout. */
export function emit(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`)
}

/** The repository the session works in: the hook's cwd first, then the project directory. */
export function findTop(input) {
  for (const candidate of [input?.cwd, process.env.CLAUDE_PROJECT_DIR, process.cwd()]) {
    if (!candidate) continue
    try {
      const top = toplevel(candidate)
      if (top) return top
    } catch {
      // not a repository, or git is missing: try the next place
    }
  }
  return null
}
