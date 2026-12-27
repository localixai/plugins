// The CSV import: the export's format without its key column, all or nothing. Every line is
// checked before any issue is made; the first bad one is a 400 that names its line (the header is
// line 1).

import { record } from './comments.ts'
import { CsvError, parseCsv } from './csv.ts'
import { dueDate, labels, priority, status } from './fields.ts'
import { HttpError, json, text } from './http.ts'
import { memberProject, writable } from './projects.ts'
import { type Issue, type Project, type User, db, newId, now, save } from './store.ts'

const HEADER = 'title,status,priority,assignee,labels,due'

type Fields = Pick<Issue, 'title' | 'status' | 'priority' | 'assigneeId' | 'labels' | 'dueDate'>

function memberByEmail(email: string, project: Project): string | null {
  if (email === '') return null
  const user = db.users.find((u) => u.email === email.toLowerCase())
  if (!user || !project.members.includes(user.id)) throw new HttpError(400, `${email} is not a member`)
  return user.id
}

/** One line's fields as an issue's, or a 400. */
function readRow(fields: string[], project: Project): Fields {
  if (fields.length !== 6) throw new HttpError(400, `a line has 6 fields, this one has ${fields.length}`)
  const [title, state, rank, assignee, list, due] = fields
  return {
    title: text(title, 'title', 1, 120),
    status: status(state),
    priority: priority(rank),
    assigneeId: memberByEmail(assignee, project),
    labels: labels(list === '' ? [] : list.split(';')),
    dueDate: dueDate(due === '' ? null : due),
  }
}

const bad = (line: number, error: string) => json({ error, line }, 400)

export async function importCsv(req: Request, user: User, id: string) {
  const project = writable(memberProject(id, user))
  const body = await req.text()
  if (body.split(/\r?\n/, 1)[0] !== HEADER) return bad(1, `the first line must be ${HEADER}`)
  const ready: Fields[] = []
  try {
    for (const row of parseCsv(body).slice(1)) {
      try {
        ready.push(readRow(row.fields, project))
      } catch (error) {
        if (error instanceof HttpError) return bad(row.line, error.message)
        throw error
      }
    }
  } catch (error) {
    if (error instanceof CsvError) return bad(error.line, error.message)
    throw error
  }
  const keys = ready.map((fields) => {
    const number = project.next++
    const at = now()
    const issue: Issue = { id: newId(), key: `${project.key}-${number}`, number, projectId: project.id, description: '', ...fields, reporterId: user.id, createdAt: at, updatedAt: at }
    db.issues.push(issue)
    record(issue, user, 'created', {}, false)
    return issue.key
  })
  save('projects', 'issues', 'activity')
  return json({ created: keys.length, keys }, 201)
}
