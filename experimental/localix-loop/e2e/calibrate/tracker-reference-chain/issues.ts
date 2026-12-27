// Issues: creation, reading, the list with its filters and pages, changes and deletion.

import { assignee, description, dueDate, labels, priority, status, today } from './fields.ts'
import { body, fail, json, noContent, text } from './http.ts'
import { memberProject, writable } from './projects.ts'
import { type Issue, type Project, type User, db, newId, now, save } from './store.ts'
import { record } from './comments.ts'

const MOVES = new Set(['todo>doing', 'doing>review', 'review>done', 'review>doing', 'doing>todo', 'done>review'])

/** The issue with this key if the user is a member of its project, else 404. */
export function memberIssue(key: string, user: User): { issue: Issue; project: Project } {
  const issue = db.issues.find((i) => i.key === key)
  const project = issue && db.projects.find((p) => p.id === issue.projectId)
  if (!issue || !project || !project.members.includes(user.id)) fail(404, 'no such issue')
  return { issue: issue!, project: project! }
}

export async function createIssue(req: Request, user: User, id: string) {
  const project = writable(memberProject(id, user))
  const b = await body(req)
  const fields = {
    title: text(b.title, 'title', 1, 120),
    description: b.description === undefined ? '' : description(b.description),
    priority: b.priority === undefined ? 'medium' : priority(b.priority),
    labels: b.labels === undefined ? [] : labels(b.labels),
    assigneeId: b.assigneeId === undefined ? null : assignee(b.assigneeId, project),
    dueDate: b.dueDate === undefined ? null : dueDate(b.dueDate),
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
  writable(project)
  const b = await body(req)
  const next: Partial<Issue> = {}
  if (b.title !== undefined) next.title = text(b.title, 'title', 1, 120)
  if (b.description !== undefined) next.description = description(b.description)
  if (b.priority !== undefined) next.priority = priority(b.priority)
  if (b.labels !== undefined) next.labels = labels(b.labels)
  if (b.assigneeId !== undefined) next.assigneeId = assignee(b.assigneeId, project)
  if (b.dueDate !== undefined) next.dueDate = dueDate(b.dueDate)
  if (b.status !== undefined) {
    const to = status(b.status)
    if (to !== issue.status && !MOVES.has(`${issue.status}>${to}`)) fail(409, `cannot move from ${issue.status} to ${to}`)
    next.status = to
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
  writable(project)
  if (issue.reporterId !== user.id && project.ownerId !== user.id) fail(403, 'only the reporter or the owner deletes')
  db.issues = db.issues.filter((i) => i !== issue)
  db.comments = db.comments.filter((c) => c.issueId !== issue.id)
  db.activity = db.activity.filter((a) => a.issueId !== issue.id)
  save('issues', 'comments', 'activity')
  return noContent()
}

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 }
const newest = (a: Issue, b: Issue) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number
/** The earliest due date first, issues without one last, newest first within one date. */
const due = (a: Issue, b: Issue) =>
  (a.dueDate ?? '\uffff').localeCompare(b.dueDate ?? '\uffff') || newest(a, b)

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
  const overdue = q.get('overdue') === 'true' ? today(req) : null
  let items = db.issues.filter(
    (i) =>
      i.projectId === project.id &&
      (status === null || i.status === status) &&
      (label === null || i.labels.includes(label)) &&
      (who === null || i.assigneeId === who) &&
      (!words || i.title.toLowerCase().includes(words) || i.description.toLowerCase().includes(words)) &&
      (overdue === null || (i.dueDate !== null && i.dueDate < overdue && i.status !== 'done')),
  )
  const sort = q.get('sort') ?? '-created'
  if (sort === 'created') items.sort((a, b) => -newest(a, b))
  else if (sort === 'priority') items.sort((a, b) => RANK[a.priority] - RANK[b.priority] || newest(a, b))
  else if (sort === '-created') items.sort(newest)
  else if (sort === 'due') items.sort(due)
  else fail(400, 'sort is -created, created, priority or due')
  const total = items.length
  const offset = count(q.get('offset'), 0, Number.MAX_SAFE_INTEGER)
  items = items.slice(offset, offset + count(q.get('limit'), 20, 100))
  return json({ items, total })
}
