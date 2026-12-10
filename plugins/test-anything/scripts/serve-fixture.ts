/**
 * Serves a fixture app from `fixtures/<name>/public` for the evaluation runs:
 * `bun scripts/serve-fixture.ts buggy-shop [--port 4173] [--variant price|rename]`. A variant
 * rewrites the app's `VARIANT` constant, so the same flows can replay against a regression.
 * Anything not in `public/` is a 404, the seeded-bug list included.
 */
import { join, normalize } from 'node:path'

const [name = 'buggy-shop', ...rest] = Bun.argv.slice(2)
const flag = (key: string): string | undefined => {
  const at = rest.indexOf(key)
  return at >= 0 ? rest[at + 1] : undefined
}
const port = Number(flag('--port') ?? 4173)
const variant = flag('--variant') ?? 'none'
const root = join(import.meta.dir, '..', 'fixtures', name, 'public')
// A variant the app does not know would serve the unchanged app and pass every replay.
const app = await Bun.file(join(root, 'app.js')).text()
if (variant !== 'none' && !app.includes(`VARIANT === '${variant}'`)) {
  console.error(`${name} has no variant ${variant}`)
  process.exit(1)
}

const server = Bun.serve({
  port,
  async fetch(request) {
    const path = new URL(request.url).pathname
    const file = Bun.file(join(root, normalize(path === '/' ? '/index.html' : path)))
    if (!(await file.exists())) return new Response('Not found', { status: 404 })
    if (path.endsWith('app.js') && variant !== 'none') {
      const text = (await file.text()).replace(
        "const VARIANT = 'none'",
        `const VARIANT = '${variant}'`,
      )
      return new Response(text, { headers: { 'content-type': 'text/javascript' } })
    }
    return new Response(file)
  },
})
console.log(`serving ${name} (variant ${variant}) at http://localhost:${server.port}/`)
