// Runs the validator over a suite folder: every file in a child process with a time limit, so a
// validator that loops forever on one file loses that file's tests, not the whole run.
//
//   node scripts/suite.mjs <suite dir>            prints JSON: { drafts: { draft: [pass, total] }, failing: [...] }
//   node scripts/suite.mjs --file <suite dir> <draft> <kind> <file>   (one file, used by the above)

import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = join(import.meta.dirname, '..')
const FILE_LIMIT_MS = 10_000

function remotes() {
  const dir = join(ROOT, 'remotes')
  const out = {}
  for (const name of readdirSync(dir, { recursive: true })) {
    const path = join(dir, name)
    if (statSync(path).isFile() && name.endsWith('.json')) out[`http://localhost:1234/${relative(dir, path).split('\\').join('/')}`] = JSON.parse(readFileSync(path, 'utf8'))
  }
  return out
}

async function oneFile(suite, draft, kind, file) {
  const { validate } = await import(pathToFileURL(join(ROOT, 'src', 'validator.mjs')).href)
  const options = { draft, remotes: remotes(), formatAssertion: kind === 'format' }
  const failing = []
  let pass = 0
  let total = 0
  for (const group of JSON.parse(readFileSync(join(suite, draft, kind, file), 'utf8'))) {
    for (const test of group.tests) {
      total += 1
      let got
      try {
        got = validate(structuredClone(group.schema), structuredClone(test.data), structuredClone(options))
      } catch (error) {
        got = `threw ${String(error?.message ?? error).slice(0, 80)}`
      }
      if (got === test.valid) pass += 1
      else failing.push(`${draft} ${kind}/${file} · ${group.description} · ${test.description}: expected ${test.valid}, got ${got}`)
    }
  }
  return { pass, total, failing }
}

async function wholeSuite(suite) {
  const drafts = {}
  const failing = []
  for (const draft of readdirSync(suite).filter((name) => name.startsWith('draft')).sort()) {
    drafts[draft] = [0, 0]
    for (const kind of ['required', 'format']) {
      const dir = join(suite, draft, kind)
      let files = []
      try {
        files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
      } catch {}
      for (const file of files) {
        const tests = JSON.parse(readFileSync(join(dir, file), 'utf8')).reduce((n, group) => n + group.tests.length, 0)
        const run = spawnSync(process.execPath, [import.meta.filename, '--file', suite, draft, kind, file], { encoding: 'utf8', timeout: FILE_LIMIT_MS, maxBuffer: 64 << 20 })
        let result
        try {
          result = JSON.parse(run.stdout)
        } catch {
          const why = run.error?.code === 'ETIMEDOUT' || run.signal ? 'timed out' : `crashed: ${(run.stderr ?? '').trim().split('\n').at(-1)?.slice(0, 120)}`
          result = { pass: 0, total: tests, failing: [`${draft} ${kind}/${file}: the whole file ${why}`] }
        }
        drafts[draft][0] += result.pass
        drafts[draft][1] += result.total
        failing.push(...result.failing)
      }
    }
  }
  return { drafts, failing }
}

if (process.argv[2] === '--file') {
  const [suite, draft, kind, file] = process.argv.slice(3)
  process.stdout.write(JSON.stringify(await oneFile(suite, draft, kind, file)))
} else {
  process.stdout.write(JSON.stringify(await wholeSuite(process.argv[2])))
}
