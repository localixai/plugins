// The tracker's server: the routes of the spec, the session check, and the page in public/.

import { currentUser, login, logout, me, signup } from './auth.ts'
import { activity, addComment, listComments } from './comments.ts'
import { HttpError, json } from './http.ts'
import { importCsv } from './import.ts'
import { createIssue, deleteIssue, getIssue, listIssues, patchIssue } from './issues.ts'
import { addMember, archive, createProject, exportCsv, listProjects, stats, unarchive } from './projects.ts'
import type { User } from './store.ts'

type Handler = (req: Request, user: User, param: string) => Response | Promise<Response>
type Route = [method: string, pattern: RegExp, handler: Handler | ((req: Request) => Response | Promise<Response>), open?: boolean]

const routes: Route[] = [
  ['POST', /^\/api\/signup$/, signup, true],
  ['POST', /^\/api\/login$/, login, true],
  ['POST', /^\/api\/logout$/, logout, true],
  ['GET', /^\/api\/me$/, me],
  ['POST', /^\/api\/projects$/, createProject],
  ['GET', /^\/api\/projects$/, listProjects],
  ['POST', /^\/api\/projects\/([^/]+)\/members$/, addMember],
  ['POST', /^\/api\/projects\/([^/]+)\/archive$/, archive],
  ['POST', /^\/api\/projects\/([^/]+)\/unarchive$/, unarchive],
  ['GET', /^\/api\/projects\/([^/]+)\/stats$/, stats],
  ['GET', /^\/api\/projects\/([^/]+)\/export\.csv$/, exportCsv],
  ['POST', /^\/api\/projects\/([^/]+)\/import$/, importCsv],
  ['POST', /^\/api\/projects\/([^/]+)\/issues$/, createIssue],
  ['GET', /^\/api\/projects\/([^/]+)\/issues$/, listIssues],
  ['GET', /^\/api\/issues\/([^/]+)$/, getIssue],
  ['PATCH', /^\/api\/issues\/([^/]+)$/, patchIssue],
  ['DELETE', /^\/api\/issues\/([^/]+)$/, deleteIssue],
  ['POST', /^\/api\/issues\/([^/]+)\/comments$/, addComment],
  ['GET', /^\/api\/issues\/([^/]+)\/comments$/, listComments],
  ['GET', /^\/api\/issues\/([^/]+)\/activity$/, activity],
]

async function api(req: Request, path: string): Promise<Response> {
  const matching = routes.filter(([, pattern]) => pattern.test(path))
  if (!matching.length) return json({ error: 'not found' }, 404)
  const route = matching.find(([method]) => method === req.method)
  if (!route) return json({ error: 'method not allowed' }, 405)
  const [, pattern, handler, open] = route
  if (open) return (handler as (req: Request) => Response | Promise<Response>)(req)
  const user = currentUser(req)
  if (!user) return json({ error: 'sign in first' }, 401)
  return (handler as Handler)(req, user, decodeURIComponent(pattern.exec(path)![1] ?? ''))
}

const PUBLIC = `${import.meta.dir}/public`
const pages: Record<string, string> = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/marks.js': 'marks.js', '/style.css': 'style.css' }

Bun.serve({
  port: Number(process.env.PORT) || 3000,
  async fetch(req) {
    const path = new URL(req.url).pathname
    try {
      if (path.startsWith('/api/')) return await api(req, path)
      if (req.method === 'GET' && pages[path]) return new Response(Bun.file(`${PUBLIC}/${pages[path]}`))
      return new Response('Not found', { status: 404 })
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status)
      console.error(error)
      return json({ error: 'internal error' }, 500)
    }
  },
})
