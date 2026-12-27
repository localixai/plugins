// A stand-in `gh` and the scout command, for the tests of lib/known.
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'scout-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/** A `gh` that answers from `answers`: the first whose `when` is in its arguments; it writes down every call. */
export function gh(t, answers) {
  const dir = folder(t)
  const path = join(dir, 'gh')
  writeFileSync(join(dir, 'answers.json'), JSON.stringify(answers))
  writeFileSync(path, `#!/usr/bin/env node
const fs = require('fs'), args = process.argv.slice(2).join(' ')
fs.appendFileSync(${JSON.stringify(join(dir, 'calls'))}, args + '\\n')
const n = fs.readFileSync(${JSON.stringify(join(dir, 'calls'))}, 'utf8').split('\\n').filter((l) => l === args).length
const one = JSON.parse(fs.readFileSync(${JSON.stringify(join(dir, 'answers.json'))}, 'utf8')).find((a) => args.includes(a.when) && (!a.time || a.time === n)) ?? { status: 404, body: { message: 'Not Found' } }
process.stdout.write((args.includes('--include') ? 'HTTP/2.0 ' + (one.status ?? 200) + ' X\\r\\n' + Object.entries(one.headers ?? {}).map(([k, v]) => k + ': ' + v + '\\r\\n').join('') + '\\r\\n' : '') + (typeof one.body === 'string' ? one.body : JSON.stringify(one.body)))
process.exit((one.status ?? 200) < 300 ? 0 : 1)
`)
  chmodSync(path, 0o755)
  return { path, calls: () => { try { return readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean) } catch { return [] } } }
}

export const repo = (full_name, description, stars = 10, more = {}) => ({ full_name, description, stargazers_count: stars, html_url: `https://github.com/${full_name}`, pushed_at: '2026-12-01T00:00:00Z', created_at: '2025-01-01T00:00:00Z', archived: false, license: { spdx_id: 'MIT' }, language: 'Rust', topics: [], ...more })
export const page = (...items) => ({ total_count: items.length, items })

export const scout = (t, { gh: fake, home = folder(t), cwd }, ...args) => ({ home, ...spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/scout.mjs', import.meta.url)), ...args], { encoding: 'utf8', cwd, env: { ...process.env, SCOUT_HOME: home, SCOUT_GH: fake?.path ?? '/nowhere/gh' } }) })
