// Plain JSON files in DATA_DIR, one per collection, rewritten whole (through a temporary file and
// a rename) after every change, so everything survives a restart.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = process.env.DATA_DIR || './data'
mkdirSync(DIR, { recursive: true })

export type User = { id: string; email: string; name: string; hash: string }
export type Project = { id: string; name: string; key: string; ownerId: string; members: string[]; archived: boolean; next: number }
export type Issue = {
  id: string; key: string; number: number; projectId: string; title: string; description: string
  status: string; priority: string; labels: string[]; assigneeId: string | null; dueDate: string | null
  reporterId: string
  createdAt: string; updatedAt: string
}
export type Comment = { id: string; issueId: string; authorId: string; body: string; createdAt: string }
export type Activity = { issueId: string; type: string; userId: string; at: string; [field: string]: unknown }

type Collections = {
  users: User[]
  sessions: Record<string, string>
  projects: Project[]
  issues: Issue[]
  comments: Comment[]
  activity: Activity[]
}

function load<K extends keyof Collections>(name: K, empty: Collections[K]): Collections[K] {
  const file = join(DIR, `${name}.json`)
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : empty
}

export const db: Collections = {
  users: load('users', []),
  sessions: load('sessions', {}),
  projects: load('projects', []),
  issues: load('issues', []),
  comments: load('comments', []),
  activity: load('activity', []),
}

export function save(...names: (keyof Collections)[]) {
  for (const name of names) {
    const file = join(DIR, `${name}.json`)
    writeFileSync(`${file}.tmp`, JSON.stringify(db[name]))
    renameSync(`${file}.tmp`, file)
  }
}

export const newId = () => crypto.randomUUID()
export const now = () => new Date().toISOString()
