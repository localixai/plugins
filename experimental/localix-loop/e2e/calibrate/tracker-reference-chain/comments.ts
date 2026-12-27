// Comments and the activity of an issue.

import { body, json, text } from './http.ts'
import { memberIssue } from './issues.ts'
import { writable } from './projects.ts'
import { type Comment, type Issue, type User, db, newId, now, save } from './store.ts'

/** Adds an activity entry; `persist` false leaves the saving to the caller. */
export function record(issue: Issue, user: User, type: string, fields: Record<string, unknown>, persist = true) {
  db.activity.push({ issueId: issue.id, type, userId: user.id, at: now(), ...fields })
  if (persist) save('activity')
}

export async function addComment(req: Request, user: User, key: string) {
  const { issue, project } = memberIssue(key, user)
  writable(project)
  const comment: Comment = { id: newId(), issueId: issue.id, authorId: user.id, body: text((await body(req)).body, 'body', 1, 2000), createdAt: now() }
  db.comments.push(comment)
  record(issue, user, 'commented', { commentId: comment.id }, false)
  save('comments', 'activity')
  return json(comment, 201)
}

export function listComments(_req: Request, user: User, key: string) {
  const { issue } = memberIssue(key, user)
  return json(db.comments.filter((c) => c.issueId === issue.id))
}

export function activity(_req: Request, user: User, key: string) {
  const { issue } = memberIssue(key, user)
  return json(db.activity.filter((a) => a.issueId === issue.id).map(({ issueId: _id, ...entry }) => entry))
}
