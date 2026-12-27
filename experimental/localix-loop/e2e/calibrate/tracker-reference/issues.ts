// Issues: creation, reading, the list with its filters and pages, changes and deletion.

import { body, fail, json, noContent, str, text } from './http.ts'
import { memberProject } from './projects.ts'
import { type Issue, type Project, type User, db, newId, now, save } from './store.ts'
import { record } from './comments.ts'

const PRIORITIES = ['low', 'medium', 'high']
const STATUSES = ['todo', 'doing', 'done']
const MOVES = new Set(['todo>doing', 'doing>done', 'doing>todo', 'done>doing'])

/** The issue with this key if the user is a member of its project, else 404. */
export function memberIssue(key: string, user: User): { issue: Issue; project: Project } {
  const issue = db.issues.find((i) => i.key === key)
  const project = issue && db.projects.find((p) => p.id === issue.projectId)
  if (!issue || !project || !project.members.includes(user.id)) fail(404, 'no such issue')
  return { issue: issue!, project: project! }
}

function labels(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 10) fail(400, 'labels must be a list of up to 10')
  const list = value as unknown[]
  for (const l of list) if (typeof l !== 'string' || l.length < 1 || l.length > 20) fail(400, 'a label is 1 to 20 characters')
  if (new Set(list).size !== list.length) fail(400, 'labels must be distinct')
  return list as string[]
}

function description(value: unknown): string {
  const s = str(value, 'description')
  if (s.length > 5000) fail(400, 'description is at most 5000 characters')
  return s
}

function priority(value: unknown): string {
  if (!PRIORITIES.includes(value as string)) fail(400, 'priority is low, medium or high')
  return value as string
}

function assignee(value: unknown, project: Project): string | null {
  if (value === null) return null
  if (typeof value !== 'string' || !project.members.includes(value)) fail(400, 'the assignee must be a member')
  return value as string
}

export async function createIssue(req: Request, user: User, id: string) {
  const project = memberProject(id, user)
  const b = await body(req)
  const fields = {
    title: text(b.title, 'title', 1, 120),
    description: b.description === undefined ? '' : description(b.description),
    priority: b.priority === undefined ? 'medium' : priority(b.priority),
    labels: b.labels === undefined ? [] : labels(b.labels),
    assigneeId: b.assigneeId === undefined ? null : assignee(b.assigneeId, project),
  }
  const number = project.next++
  const at = now()
  const issue: Issue = { id: newId(), key: `${project.key}-${number}`, number, projectId: project.id, ...fields, status: 'todo', reporterId: user.id, createdAt: at, updatedAt: at }
  db.issues.push(issue)
  record(issue, user, 'created', {}, false)
  save('projects', 'issues', 'activity')
  return json(issue, 201)
}

export const getIssue = (_req: Request, user: User, key: string) => json(memberIssue(key, user).issue)

export async function patchIssue(req: Request, user: User, key: string) {
  const { issue, project } = memberIssue(key, user)
  const b = await body(req)
  const next: Partial<Issue> = {}
  if (b.title !== undefined) next.title = text(b.title, 'title', 1, 120)
  if (b.description !== undefined) next.description = description(b.description)
  if (b.priority !== undefined) next.priority = priority(b.priority)
  if (b.labels !== undefined) next.labels = labels(b.labels)
  if (b.assigneeId !== undefined) next.assigneeId = assignee(b.assigneeId, project)
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status as string)) fail(400, 'status is todo, doing or done')
    if (b.status !== issue.status && !MOVES.has(`${issue.status}>${b.status}`)) fail(409, `cannot move from ${issue.status} to ${b.status}`)
    next.status = b.status as string
  }
  if (next.status !== undefined && next.status !== issue.status) record(issue, user, 'status', { from: issue.status, to: next.status }, false)
  if (next.assigneeId !== undefined && next.assigneeId !== issue.assigneeId) record(issue, user, 'assigned', { to: next.assigneeId }, false)
  let at = now()
  if (Date.parse(at) <= Date.parse(issue.updatedAt)) at = new Date(Date.parse(issue.updatedAt) + 1).toISOString()
  Object.assign(issue, next, { updatedAt: at })
  save('issues', 'activity')
  return json(issue)
}

export function deleteIssue(_req: Request, user: User, key: string) {
  const { issue, project } = memberIssue(key, user)
  if (issue.reporterId !== user.id && project.ownerId !== user.id) fail(403, 'only the reporter or the owner deletes')
  db.issues = db.issues.filter((i) => i !== issue)
  db.comments = db.comments.filter((c) => c.issueId !== issue.id)
  db.activity = db.activity.filter((a) => a.issueId !== issue.id)
  save('issues', 'comments', 'activity')
  return noContent()
}

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 }
const newest = (a: Issue, b: Issue) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number

function count(value: string | null, fallback: number, max: number) {
  const n = value === null ? fallback : Number.parseInt(value, 10)
  return Number.isNaN(n) || n < 0 ? fallback : Math.min(n, max)
}

export function listIssues(req: Request, user: User, id: string) {
  const project = memberProject(id, user)
  const q = new URL(req.url).searchParams
  const status = q.get('status')
  const label = q.get('label')
  const who = q.get('assignee') === 'me' ? user.id : q.get('assignee')
  const words = q.get('q')?.toLowerCase()
  let items = db.issues.filter(
    (i) =>
      i.projectId === project.id &&
      (status === null || i.status === status) &&
      (label === null || i.labels.includes(label)) &&
      (who === null || i.assigneeId === who) &&
      (!words || i.title.toLowerCase().includes(words) || i.description.toLowerCase().includes(words)),
  )
  const sort = q.get('sort') ?? '-created'
  if (sort === 'created') items.sort((a, b) => -newest(a, b))
  else if (sort === 'priority') items.sort((a, b) => RANK[a.priority] - RANK[b.priority] || newest(a, b))
  else if (sort === '-created') items.sort(newest)
  else fail(400, 'sort is -created, created or priority')
  const total = items.length
  const offset = count(q.get('offset'), 0, Number.MAX_SAFE_INTEGER)
  items = items.slice(offset, offset + count(q.get('limit'), 20, 100))
  return json({ items, total })
}
