// The transcript reader on generated files (LS-EVID-4): a transcript is input tokendoctor does not
// control, read in chunks, so lines split across chunk edges, multi-byte characters cut in two,
// lines over the limit, empty lines, garbage and a missing last newline are generated and checked
// against a reference that splits the whole file at once. A failure prints the seed that repeats it.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { lines, readRows, slimRow } from '../lib/transcript.mjs'

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PIECES = ['a', 'é', '→', '😀', ' ', '"', '\\', '{', '}', '\r', '\t', '\u0000']
function line(next) {
  const r = next()
  if (r < 0.1) return ''
  if (r < 0.5) {
    const usage = { input_tokens: Math.floor(next() * 9), output_tokens: 1 }
    return JSON.stringify({ type: 'assistant', uuid: `u${Math.floor(next() * 1e6)}`, timestamp: '2026-12-01T10:00:00Z', message: { id: `m${Math.floor(next() * 50)}`, model: 'claude-sonnet-5-5', usage, content: [{ type: 'text', text: 'é😀'.repeat(Math.floor(next() * 30)) }] } })
  }
  if (r < 0.6) return JSON.stringify([1, 2])
  if (r < 0.65) return 'null'
  return Array.from({ length: Math.floor(next() * 120) }, () => PIECES[Math.floor(next() * PIECES.length)]).join('')
}

// The reference: split the whole buffer on newline bytes; a line over `max` bytes is skipped; the
// part after the last newline is a line only when it is not empty.
function reference(buf, max) {
  const out = []
  const skipped = { lines: 0, bytes: 0 }
  const parts = []
  let start = 0
  for (let nl; (nl = buf.indexOf(10, start)) !== -1; start = nl + 1) parts.push(buf.subarray(start, nl))
  const last = buf.subarray(start)
  for (const [i, p] of [...parts, last].entries()) {
    if (i === parts.length && p.length === 0) continue
    if (p.length > max) {
      skipped.lines++
      skipped.bytes += p.length
    } else out.push(p.toString('utf8'))
  }
  return { out, skipped }
}

test('lines() matches the whole-file reference on generated transcripts, any chunk size', () => {
  const seed = Number(process.env.SEED ?? 20261201)
  const next = rng(seed)
  const dir = mkdtempSync(join(tmpdir(), 'tokendoctor-fuzz-'))
  try {
    for (let round = 0; round < 150; round++) {
      const rows = Array.from({ length: Math.floor(next() * 30) }, () => line(next))
      const text = rows.join('\n') + (next() < 0.5 ? '\n' : '')
      const buf = Buffer.from(text, 'utf8')
      const file = join(dir, `t${round}.jsonl`)
      writeFileSync(file, buf)
      const chunk = 1 + Math.floor(next() * 64)
      const max = next() < 0.3 ? 1 + Math.floor(next() * 200) : 1 << 20
      const skipped = { lines: 0, bytes: 0 }
      const got = [...lines(file, { chunk, max, skipped })]
      const want = reference(buf, max)
      const where = `seed ${seed}, round ${round}, chunk ${chunk}, max ${max}`
      assert.deepEqual(got, want.out, where)
      assert.deepEqual(skipped, want.skipped, where)

      // readRows never throws, and keeps only what parses to an object, slimmed.
      const rowsRead = readRows(file, { chunk, max })
      const parsed = want.out.flatMap((l) => {
        try {
          const r = slimRow(JSON.parse(l))
          return r ? [r] : []
        } catch {
          return []
        }
      })
      assert.ok(rowsRead.length <= parsed.length, where)
      for (const r of rowsRead) assert.equal(typeof r, 'object', where)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
