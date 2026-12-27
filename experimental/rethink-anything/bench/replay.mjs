#!/usr/bin/env node
// Searches with the project that answers them. The first list is what agents really asked in the author's sessions
// (November and December 2026) and where they came to in the end; the tool was tuned on it. The second was
// written down before the tool ever ran on it. Whether the first ten results hold the project: `gh search repos "…"`, as it was
// asked then, against `scout find` with the same words. One wording each: what the tool does, not the skill.
//   node bench/replay.mjs        about four minutes, for GitHub's limits; writes bench/results/replay.json
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { find } from '../lib/known/find.mjs'
import { place } from '../lib/known/quota.mjs'
import { open } from '../lib/known/store.mjs'

const TUNED = [
  ['quickemu windows', 'quickemu-project/quickemu'],
  ['mido windows download', 'elliotkillick/mido'],
  ['windows vm docker automatic', 'dockur/windows'],
  ['android emulator agent mcp', 'mobile-next/mobile-mcp'],
  ['acp agent daemon', 'smagnuso/hydra-acp'],
  ['chrome devtools mcp', 'chromedevtools/chrome-devtools-mcp'],
  ['macos virtual machine agent', 'trycua/cua'],
  ['tart macos virtual machine apple silicon', 'openai/tart'],
  ['macos vm cli apple silicon', 'openai/tart'],
  ['vscode agent client protocol', 'formulahendry/vscode-acp'],
  ['obsidian agent client protocol', 'rait-09/obsidian-agent-client'],
  ['ios linux emulator arm64', 'ish-app/ish'],
  ['linux wasm browser kernel', 'container2wasm/container2wasm'],
  ['browser agent extension', 'nanobrowser/nanobrowser'],
  ['claude code codex desktop app', 'pingdotgg/t3code'],
]
const UNSEEN = [
  ['streaming markdown renderer react', 'vercel/streamdown'],
  ['keyboard android privacy offline', 'heliborg/heliboard'],
  ['evolve programs llm alphaevolve', 'algorithmicsuperintelligence/openevolve'],
  ['coding agent orchestrator worktrees', 'stablyai/orca'],
  ['fix broken json llm', 'mangiucugna/json_repair'],
  ['durable execution rust', 'restatedev/restate'],
  ['vector database embedded rust', 'lancedb/lancedb'],
  ['browser automation agent cli snapshot', 'vercel-labs/agent-browser'],
  ['android screen mirror adb', 'genymobile/scrcpy'],
  ['sandbox code execution firecracker agents', 'e2b-dev/runtime'],
  ['local first sync engine postgres', 'electric-sql/electric'],
  ['terminal multiplexer rust', 'zellij-org/zellij'],
]
const store = open(mkdtempSync(join(tmpdir(), 'scout-replay-')))
const rows = []
for (const [set, query, want] of [...TUNED.map((one) => ['tuned', ...one]), ...UNSEEN.map((one) => ['unseen', ...one])]) {
  await sleep(place(store.queue(), 'search'))
  const { stdout } = spawnSync('gh', ['search', 'repos', query, '--sort', 'stars', '--limit', '10', '--json', 'fullName'], { encoding: 'utf8' })
  const then = JSON.parse(stdout || '[]').map((one) => one.fullName.toLowerCase())
  const { items } = await find(store, 'repos', [query])
  const now = items.map((one) => one.id.toLowerCase())
  rows.push({ set, query, want, phrase: { found: then.length, place: then.indexOf(want) + 1 || null }, scout: { found: now.length, place: now.indexOf(want) + 1 || null } })
  console.log(`${query} → ${want}: phrase ${then.length} found, place ${rows.at(-1).phrase.place ?? 'none'}; scout ${now.length}, place ${rows.at(-1).scout.place ?? 'none'}`)
}
const summary = Object.fromEntries(['tuned', 'unseen'].map((set) => {
  const mine = rows.filter((row) => row.set === set)
  const count = (test) => Object.fromEntries(['phrase', 'scout'].map((side) => [side, mine.filter((row) => test(row[side])).length]))
  return [set, { questions: mine.length, empty: count((r) => !r.found), inTen: count((r) => r.place && r.place <= 10), first: count((r) => r.place === 1) }]
}))
mkdirSync(new URL('results/', import.meta.url), { recursive: true })
writeFileSync(new URL('results/replay.json', import.meta.url), `${JSON.stringify({ date: new Date().toISOString().slice(0, 10), summary, rows }, null, 2)}\n`)
console.log(JSON.stringify(summary, null, 1))
