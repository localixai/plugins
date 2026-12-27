// GitHub through the person's own `gh`. A search is sent as words: `gh search repos "a b c"` would look
// for that exact phrase and answer "nothing" for projects that exist.

import { execFile } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { place } from './quota.mjs'

const run = (args, input) => new Promise((resolve, reject) => {
  const child = execFile(process.env.SCOUT_GH || 'gh', args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 }, (error, stdout, stderr) => {
    if (error?.code === 'ENOENT') return reject(new Error('the GitHub command `gh` is not here: https://cli.github.com, then `gh auth login`'))
    resolve({ ok: !error, stdout, stderr })
  })
  if (input) child.stdin.end(input)
})

/** Splits what `gh api --include` prints into the status, the headers and the body. */
export function parse(text) {
  const cut = /\r?\n\r?\n/.exec(text)
  const head = cut ? text.slice(0, cut.index) : text
  const headers = Object.fromEntries(head.split(/\r?\n/).slice(1).map((line) => [line.slice(0, line.indexOf(':')).toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]))
  return { status: Number(/^HTTP\S* (\d+)/.exec(head)?.[1] ?? 0), headers, body: cut ? text.slice(cut.index + cut[0].length) : '' }
}

/** How long GitHub asks to wait before the same request may come again; undefined when it is no limit. */
export function pause({ status, headers, body }, now = Date.now()) {
  if (status !== 429 && !(status === 403 && /rate limit/i.test(body))) return undefined
  if (headers['retry-after']) return Number(headers['retry-after']) * 1000
  return Math.max(1000, Number(headers['x-ratelimit-reset'] ?? 0) * 1000 - now + 1000)
}

async function get(path, { params = {}, accept, kind, queue } = {}) {
  const args = ['api', '--include', '-X', 'GET', path, ...Object.entries(params).flatMap(([name, value]) => ['-f', `${name}=${value}`]), ...(accept ? ['-H', `Accept: ${accept}`] : [])]
  for (let last = false; ; last = true) {
    if (kind) await sleep(place(queue, kind))
    const { stdout, stderr } = await run(args)
    const answer = parse(stdout)
    if (answer.status >= 200 && answer.status < 300) return answer.body
    const wait = pause(answer)
    if (wait === undefined || last || wait > 90_000) {
      const error = new Error(`GitHub answered ${answer.status || 'nothing'} for ${path}: ${(answer.body || stderr).replace(/\s+/g, ' ').slice(0, 200)}`)
      error.status = answer.status
      throw error
    }
    await sleep(wait)
  }
}

const SEARCH = {
  repos: { path: 'search/repositories', kind: 'search', per: 50 },
  code: { path: 'search/code', kind: 'code', per: 20, accept: 'application/vnd.github.text-match+json' },
  issues: { path: 'search/issues', kind: 'search', per: 15, add: 'is:issue' },
  prs: { path: 'search/issues', kind: 'search', per: 15, add: 'is:pr' },
}

export async function search(store, where, words, extra = {}) {
  const { path, kind, per, accept, add } = SEARCH[where]
  const params = { q: [words, add].filter(Boolean).join(' '), per_page: per, ...extra }
  const { total_count: total, items } = await store.answer(`${where} ${JSON.stringify(params)}`, async () => JSON.parse(await get(path, { params, accept, kind, queue: store.queue() })))
  return { total, items: items.map(SHAPE[where]) }
}

const thread = (i) => ({ id: `${i.repository_url.replace(/^.*\/repos\//, '')}#${i.number}`, url: i.html_url, title: i.title, state: i.pull_request ? (i.pull_request.merged_at ? 'merged' : i.state === 'open' ? 'open' : 'closed unmerged') : `${i.state}${i.state_reason ? `, ${i.state_reason.replace(/_/g, ' ')}` : ''}`, date: i.updated_at.slice(0, 10), comments: i.comments, text: (i.body ?? '').replace(/\s+/g, ' ').slice(0, 220) })
const SHAPE = {
  repos: (i) => ({ id: i.full_name, url: i.html_url, stars: i.stargazers_count, pushed: i.pushed_at.slice(0, 10), created: i.created_at.slice(0, 10), archived: i.archived, licence: i.license?.spdx_id ?? 'no licence', language: i.language, text: (i.description ?? '').replace(/\s+/g, ' '), topics: i.topics ?? [] }),
  code: (i) => ({ id: `${i.repository.full_name}:${i.path}`, url: i.html_url, text: (i.text_matches?.[0]?.fragment ?? '').replace(/\s+/g, ' ').slice(0, 260) }),
  issues: thread,
  prs: thread,
}

const FACTS = `query($owner:String!,$name:String!,$since:GitTimestamp!){repository(owner:$owner,name:$name){nameWithOwner description isArchived isFork stargazerCount forkCount createdAt pushedAt homepageUrl licenseInfo{spdxId} primaryLanguage{name}
 defaultBranchRef{name target{... on Commit{history{totalCount} recent:history(since:$since){totalCount}}}} latestRelease{tagName publishedAt} open:issues(states:OPEN){totalCount} closed:issues(states:CLOSED){totalCount} unmerged:pullRequests(states:CLOSED){totalCount} merged:pullRequests(states:MERGED){totalCount}}}`

/** What a repository says about its life, whatever its stars: one request. */
export async function facts(store, id) {
  const [owner, name] = id.split('/')
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
  return store.answer(`facts ${id} ${since}`, async () => {
    const { ok, stdout, stderr } = await run(['api', 'graphql', '-f', `query=${FACTS}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-f', `since=${since}T00:00:00Z`])
    if (!ok) throw new Error(`GitHub knows no repository ${id}: ${stderr.trim().slice(0, 160)}`)
    return JSON.parse(stdout).data.repository
  })
}

/** A file, a folder's listing or, with no path, the README, as text. */
export async function read(store, id, path) {
  const raw = 'application/vnd.github.raw+json'
  return store.answer(`read ${id} ${path ?? ''}`, async () => {
    const body = await get(path === undefined ? `repos/${id}/readme` : `repos/${id}/contents/${path}`, { accept: raw })
    if (path === undefined || !body.startsWith('[{"')) return body
    return JSON.parse(body).map((entry) => `${entry.type === 'dir' ? `${entry.path}/` : entry.path}`).join('\n')
  })
}

export async function comments(store, thread) {
  const [id, number] = thread.split('#')
  return store.answer(`comments ${thread}`, async () => JSON.parse(await get(`repos/${id}/issues/${number}/comments`, { params: { per_page: 100 } })).map((c) => ({ by: c.user?.login, date: c.created_at.slice(0, 10), text: (c.body ?? '').replace(/\s+/g, ' ') })))
}
