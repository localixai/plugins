// Projects: creation, membership, stats and the CSV export. A project the user is not a member of
// is 404 everywhere, so nobody learns it exists.

import { body, fail, json, str, text } from './http.ts'
import { type Project, type User, db, newId, save } from './store.ts'

export const publicProject = ({ next: _next, ...p }: Project) => p

/** The project if the user is a member of it, else 404. */
export function memberProject(id: string, user: User): Project {
  const project = db.projects.find((p) => p.id === id)
  if (!project || !project.members.includes(user.id)) fail(404, 'no such project')
  return project!
}

export async function createProject(req: Request, user: User) {
  const b = await body(req)
  const name = str(b.name, 'name')
  if (name.length < 1 || name.length > 80) fail(400, 'name must be 1 to 80 characters')
  const key = str(b.key, 'key')
  if (!/^[A-Z]{2,5}$/.test(key)) fail(400, 'key must be 2 to 5 capital letters')
  if (db.projects.some((p) => p.key === key)) fail(409, 'this key is in use')
  const project: Project = { id: newId(), name, key, ownerId: user.id, members: [user.id], next: 1 }
  db.projects.push(project)
  save('projects')
  return json(publicProject(project), 201)
}

export const listProjects = (_req: Request, user: User) =>
  json(db.projects.filter((p) => p.members.includes(user.id)).map(publicProject))

export async function addMember(req: Request, user: User, id: string) {
  const project = memberProject(id, user)
  if (project.ownerId !== user.id) fail(403, 'only the owner adds members')
  const email = text((await body(req)).email, 'email', 1, 320).toLowerCase()
  const member = db.users.find((u) => u.email === email)
  if (!member) fail(404, 'no account with this email')
  if (!project.members.includes(member!.id)) {
    project.members.push(member!.id)
    save('projects')
  }
  return json(publicProject(project))
}

export function stats(_req: Request, user: User, id: string) {
  const project = memberProject(id, user)
  const counts = { todo: 0, doing: 0, done: 0, byPriority: { low: 0, medium: 0, high: 0 } }
  for (const issue of db.issues) {
    if (issue.projectId !== project.id) continue
    counts[issue.status as 'todo' | 'doing' | 'done']++
    counts.byPriority[issue.priority as 'low' | 'medium' | 'high']++
  }
  return json(counts)
}

const csvField = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)

export function exportCsv(_req: Request, user: User, id: string) {
  const project = memberProject(id, user)
  const issues = db.issues.filter((i) => i.projectId === project.id).sort((a, b) => a.number - b.number)
  const lines = ['key,title,status,priority,assignee,labels']
  for (const i of issues) {
    const assignee = i.assigneeId ? (db.users.find((u) => u.id === i.assigneeId)?.email ?? '') : ''
    lines.push([i.key, i.title, i.status, i.priority, assignee, i.labels.join(';')].map(csvField).join(','))
  }
  return new Response(lines.join('\r\n') + '\r\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } })
}
