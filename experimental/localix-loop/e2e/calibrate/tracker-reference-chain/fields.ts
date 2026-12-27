// The checks of an issue's fields, shared by the JSON routes and the CSV import. Each returns the
// value to keep or throws a 400.

import { fail, str } from './http.ts'
import type { Project } from './store.ts'

export const PRIORITIES = ['low', 'medium', 'high']
export const STATUSES = ['todo', 'doing', 'review', 'done']

export function labels(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 10) fail(400, 'labels must be a list of up to 10')
  const list = value as unknown[]
  for (const l of list) if (typeof l !== 'string' || l.length < 1 || l.length > 20) fail(400, 'a label is 1 to 20 characters')
  if (new Set(list).size !== list.length) fail(400, 'labels must be distinct')
  return list as string[]
}

export function description(value: unknown): string {
  const s = str(value, 'description')
  if (s.length > 5000) fail(400, 'description is at most 5000 characters')
  return s
}

export function priority(value: unknown): string {
  if (!PRIORITIES.includes(value as string)) fail(400, 'priority is low, medium or high')
  return value as string
}

export function status(value: unknown): string {
  if (!STATUSES.includes(value as string)) fail(400, 'status is todo, doing, review or done')
  return value as string
}

export function assignee(value: unknown, project: Project): string | null {
  if (value === null) return null
  if (typeof value !== 'string' || !project.members.includes(value)) fail(400, 'the assignee must be a member')
  return value as string
}

/** True when `value` is a real calendar date written YYYY-MM-DD. */
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(y, m - 1, d)
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export function dueDate(value: unknown): string | null {
  if (value === null) return null
  if (!isDate(value)) fail(400, 'dueDate is a real date written YYYY-MM-DD, or null')
  return value as string
}

/** Today as YYYY-MM-DD: the X-Today header when it is a date, else the server's local date. */
export function today(req: Request): string {
  const header = req.headers.get('x-today')
  if (isDate(header)) return header
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
