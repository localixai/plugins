// The system half of org-install: every word it prints reaches sh as the exact bytes it stands for
// (a property over generated strings, checked against sh itself), and root refuses a tree anyone
// else can change.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { shq, systemCommands, untrustedReason } from '../lib/orginstall.mjs'

// A small seeded generator (mulberry32), so a failure prints a seed that reproduces it.
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const ALPHABET = [..."aZ0 '\"`$\\!*?;&|<>(){}[]#~%\n\t-=", 'é', '→', '\u00a0']
const word = (next) => Array.from({ length: Math.floor(next() * 24) }, () => ALPHABET[Math.floor(next() * ALPHABET.length)]).join('')

test('shq: sh reads every generated word back byte for byte', () => {
  const seed = Number(process.env.SEED ?? 20261201)
  const next = rng(seed)
  const words = Array.from({ length: 300 }, () => word(next))
  const r = spawnSync('sh', ['-c', `printf '%s\\0' ${words.map(shq).join(' ')}`], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(r.stdout.split('\0').slice(0, -1), words, `seed ${seed}`)
})

test('the system commands quote every path and write the JSON through printf %s', () => {
  const paths = { plugin: "/S/td org/tokendoctor", marketplace: "/S/td org", dropInDir: '/S/m.d', dropIn: "/S/m.d/50-it's.json" }
  const lines = systemCommands({ root: "/home/o'k/$HOME", parts: ['bin', '.claude-plugin/plugin.json'], paths, dropIn: '{"a":"$(x)"}\n', manifest: '{}\n' })
  assert.ok(lines.includes(`sudo cp -RL '/home/o'\\''k/$HOME/bin' '/S/td org/tokendoctor/bin'`))
  assert.ok(lines.some((l) => l.startsWith(`sudo mkdir -p `) && l.includes(`'/S/td org/tokendoctor/.claude-plugin'`)))
  assert.ok(lines.includes(`printf '%s' '{"a":"$(x)"}\n' | sudo tee '/S/m.d/50-it'\\''s.json' > /dev/null`))
  assert.deepEqual(systemCommands({ paths, uninstall: true }), [`sudo rm -f '/S/m.d/50-it'\\''s.json'`, `sudo rm -rf '/S/td org'`])
})

test('root runs only from a tree that root alone can change, with no links', () => {
  const tree = {
    '/t': { dir: true, uid: 0, mode: 0o755, list: ['a', 'b'] },
    '/t/a': { uid: 0, mode: 0o644 },
    '/t/b': { dir: true, uid: 0, mode: 0o755, list: [] },
  }
  const fs = {
    stat: (p) => ({ ...tree[p], isDirectory: () => !!tree[p].dir, isSymbolicLink: () => !!tree[p].link }),
    list: (p) => tree[p].list,
  }
  assert.equal(untrustedReason('/t', fs), null)
  tree['/t/a'].mode = 0o664
  assert.match(untrustedReason('/t', fs), /\/t\/a is writable by others/)
  tree['/t/a'] = { uid: 501, mode: 0o644 }
  assert.match(untrustedReason('/t', fs), /\/t\/a is not owned by root/)
  tree['/t/a'] = { uid: 0, mode: 0o777, link: true }
  assert.match(untrustedReason('/t', fs), /\/t\/a is a link/)
})
