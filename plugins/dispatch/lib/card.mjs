// The catalog: one short Markdown card per transcript in <data>/catalog/, for the agent to search with
// its own Grep and Read (D3). A transcript runs to hundreds of megabytes, mostly tool output; its card
// is a few kilobytes of what says what the work was: tasks, the last report, files, steps, where and
// when. A main session's card is <session>.md, a subagent's <session>--<agent>.md.
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { titleOf } from './digest.mjs'

const WRITES = 60
const READS = 30

const when = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '?')
const heaviest = (m, n) =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, n)
    .map(([p, c]) => `- ${p}${c > 1 ? ` (${c}×)` : ''}`)

/** The file name of an entry's card. */
export const cardName = (e) => (e.kind === 'sub' ? `${e.session}--${e.agent}.md` : `${e.session}.md`)

/** An entry's card as text. */
export function renderCard(e) {
  const d = e.d
  const id = e.kind === 'sub' ? e.agent : e.session
  const tasks = [...d.first, ...d.recent.filter((t) => !d.first.includes(t))]
  const lines = [
    `# ${titleOf(d, e.meta)}`,
    '',
    `id: ${id}`,
    e.kind === 'sub' ? `kind: subagent (${e.meta?.agentType || 'agent'}) of session ${e.session}` : 'kind: main session',
    `cwd: ${d.cwd || '?'}`,
    d.branch ? `branch: ${d.branch}` : null,
    d.model ? `model: ${d.model}` : null,
    `active: ${when(d.started)} → ${when(d.last)} UTC`,
    `size: ${d.turns} turns, context ${Math.round(d.context / 1000)}k tokens, ${d.compactions} compactions`,
    '',
    '## Tasks',
    ...tasks.map((t) => `- ${t}`),
  ]
  const said = d.report || d.said
  if (said) lines.push('', '## Last report', said)
  if (Object.keys(d.writes).length) lines.push('', '## Files written', ...heaviest(d.writes, WRITES))
  if (Object.keys(d.reads).length) lines.push('', '## Files read', ...heaviest(d.reads, READS))
  if (d.steps.length) lines.push('', '## Steps', ...d.steps.map((s) => `- ${s}`))
  return `${lines.filter((l) => l !== null).join('\n')}\n`
}

/**
 * Brings the catalog in line with `entries`: a card written for each entry read this time (`fresh`,
 * a Set of paths) or missing, and cards of transcripts no longer indexed removed. Returns the folder.
 */
export function syncCatalog(data, entries, fresh) {
  const dir = join(data, 'catalog')
  mkdirSync(dir, { recursive: true })
  const want = new Set()
  for (const e of entries) {
    if (e.d.turns < 1) continue
    const name = cardName(e)
    want.add(name)
    const file = join(dir, name)
    if (fresh.has(e.path) || !statSync(file, { throwIfNoEntry: false })) writeFileSync(file, renderCard(e))
  }
  for (const name of readdirSync(dir)) if (!want.has(name)) rmSync(join(dir, name), { force: true })
  return dir
}
