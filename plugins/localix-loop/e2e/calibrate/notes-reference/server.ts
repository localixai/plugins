// The notes app of e2e/fixtures/notes-app/SPEC.md, written to calibrate the bench's acceptance
// test: it must pass every check. Not given to any approach.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Note = { id: string; title: string; body: string; done: boolean; createdAt: string; seq: number }
const port = Number(process.env.PORT ?? 3000)
const dir = process.env.DATA_DIR ?? './data'
mkdirSync(dir, { recursive: true })
const file = join(dir, 'notes.json')
let notes: Note[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
let seq = notes.reduce((m, n) => Math.max(m, n.seq), 0)
const save = () => writeFileSync(file, JSON.stringify(notes))
const json = (data: unknown, status = 200) => Response.json(data, { status })
const error = (message: string, status: number) => json({ error: message }, status)
const show = ({ seq: _, ...note }: Note) => note

function check(input: Record<string, unknown>, partial: boolean): string | undefined {
  if (!partial || 'title' in input) {
    if (typeof input.title !== 'string') return 'title is required'
    const title = input.title.trim()
    if (title.length < 1 || title.length > 100) return 'title must be 1 to 100 characters'
  }
  if ('body' in input && (typeof input.body !== 'string' || input.body.length > 2000)) return 'body must be at most 2000 characters'
  if ('done' in input && typeof input.done !== 'boolean') return 'done must be a boolean'
}

async function body(request: Request): Promise<Record<string, unknown> | undefined> {
  try {
    const value = await request.json()
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
  } catch {
    return undefined
  }
}

Bun.serve({
  port,
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/') return new Response(Bun.file(join(import.meta.dir, 'index.html')))
    if (url.pathname === '/api/stats') return json({ total: notes.length, done: notes.filter((n) => n.done).length })
    if (url.pathname === '/api/notes' && request.method === 'GET') {
      const q = url.searchParams.get('q')?.toLowerCase()
      const done = url.searchParams.get('done')
      let list = [...notes].sort((a, b) => b.seq - a.seq)
      if (q) list = list.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(q))
      if (done === 'true' || done === 'false') list = list.filter((n) => n.done === (done === 'true'))
      return json(list.map(show))
    }
    if (url.pathname === '/api/notes' && request.method === 'POST') {
      const input = await body(request)
      if (!input) return error('the body is not valid JSON', 400)
      const problem = check(input, false)
      if (problem) return error(problem, 400)
      const note: Note = { id: crypto.randomUUID(), title: String(input.title).trim(), body: typeof input.body === 'string' ? input.body : '', done: false, createdAt: new Date().toISOString(), seq: ++seq }
      notes.push(note)
      save()
      return json(show(note), 201)
    }
    const match = url.pathname.match(/^\/api\/notes\/([^/]+)$/)
    if (match) {
      const note = notes.find((n) => n.id === match[1])
      if (!note) return error('no such note', 404)
      if (request.method === 'GET') return json(show(note))
      if (request.method === 'DELETE') {
        notes = notes.filter((n) => n !== note)
        save()
        return new Response(null, { status: 204 })
      }
      if (request.method === 'PATCH') {
        const input = await body(request)
        if (!input) return error('the body is not valid JSON', 400)
        const problem = check(input, true)
        if (problem) return error(problem, 400)
        if (typeof input.title === 'string') note.title = input.title.trim()
        if (typeof input.body === 'string') note.body = input.body
        if (typeof input.done === 'boolean') note.done = input.done
        save()
        return json(show(note))
      }
    }
    if (url.pathname.startsWith('/api/')) return error('not found', 404)
    return new Response('not found', { status: 404 })
  },
})
