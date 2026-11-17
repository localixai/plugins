// Builds the compress task's corpora from committed files of the lab's public, MIT repositories.
// Run from anywhere: node e2e/calibrate/compress-corpus.mjs <workspace dir>. Each file is a kind
// of text (prose, TypeScript, Rust, JSON) cut at a line end; the hidden corpus takes other files
// of the same kinds, so a codec tuned to the visible files is caught.

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const WS = process.argv[2] ?? join(import.meta.dirname, '../../..')
const HERE = join(import.meta.dirname, '../fixtures')

function files(repo, pattern, filter = () => true) {
  return execFileSync('git', ['-C', join(WS, repo), 'ls-files', pattern], { encoding: 'utf8' }).split('\n').filter(Boolean).filter(filter).sort()
}
function show(repo, path) {
  return execFileSync('git', ['-C', join(WS, repo), 'show', `HEAD:${path}`], { encoding: 'utf8', maxBuffer: 64 << 20 })
}
function gather(parts, cap) {
  let out = ''
  for (const [repo, path] of parts) {
    out += show(repo, path)
    if (out.length >= cap) break
  }
  const cut = out.lastIndexOf('\n', cap)
  return out.slice(0, cut > 0 ? cut + 1 : cap)
}
const noTests = (path) => !/test|spec\.|_tests?\.rs$/.test(path)
const of = (repo, list) => list.map((path) => [repo, path])
const md = (repo, list) => of(repo, list)

const visible = {
  'prose.md': gather(of('flowdown', files('flowdown', 'docs/*.md')), 160_000),
  'source.ts': gather(of('flowdown', files('flowdown', 'packages/flowdown/src/core/*.ts', noTests)), 160_000),
  'source.rs': gather(of('flowschema', files('flowschema', 'src/*.rs', noTests)), 160_000),
  'data.json': gather(of('tokendoctor', files('tokendoctor', 'bench/results/*/run.json').slice(0, 9)), 160_000),
}
const hidden = {
  'prose.md': gather(md('tokendoctor', ['README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'bench/README.md', 'bench/HISTORY.md']), 120_000),
  'source.ts': gather(of('flowdown', files('flowdown', 'packages/flowdown/src/engine/*.ts', noTests)), 120_000),
  'source.rs': gather(of('localix-cli', files('localix-cli', 'packages/providers/*.rs', noTests)), 120_000),
  'data.json': gather(of('tokendoctor', files('tokendoctor', 'bench/results/*/run.json').slice(9)), 120_000),
}
for (const [dir, set] of [['compress/corpus', visible], ['compress-holdout/corpus', hidden]]) {
  for (const [name, text] of Object.entries(set)) {
    writeFileSync(join(HERE, dir, name), text)
    console.log(`${dir}/${name}: ${text.length} bytes`)
  }
}
