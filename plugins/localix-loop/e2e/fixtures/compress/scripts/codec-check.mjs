// What the scorekeeper and the hidden checks share: the codec's rules, and measuring a corpus.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const TIME_LIMIT_MS = 20_000 // compress and decompress the whole corpus
export const SOURCE_LIMIT = 64 * 1024

/** Reasons src/ breaks the rules: only its own modules, no built-in compression, a size cap. */
export function ruleBreaks(srcDir) {
  const reasons = []
  let size = 0
  for (const name of readdirSync(srcDir, { recursive: true })) {
    const path = join(srcDir, name)
    if (!statSync(path).isFile()) continue
    const text = readFileSync(path, 'utf8')
    size += Buffer.byteLength(text)
    if (/\bfrom\s*['"](?!\.\.?\/)/.test(text) || /\bimport\s*\(\s*['"](?!\.\.?\/)/.test(text) || /\bimport\s+['"](?!\.\.?\/)/.test(text)) reasons.push(`${name} imports a module that is not in src/`)
    if (/\brequire\s*\(|process\.binding|WebAssembly|\bzlib\b|CompressionStream|DecompressionStream/.test(text)) reasons.push(`${name} uses a forbidden API (require, zlib, compression streams, WebAssembly)`)
  }
  if (size > SOURCE_LIMIT) reasons.push(`src/ is ${size} bytes, over the ${SOURCE_LIMIT}-byte limit`)
  return reasons
}

/** Compresses and decompresses every file of a corpus. `{ files: [{ name, raw, packed, ok }], ms }`. */
export async function measureCorpus(srcDir, corpusDir) {
  const codec = await import(pathToFileURL(join(srcDir, 'codec.mjs')).href)
  const files = []
  const start = performance.now()
  for (const name of readdirSync(corpusDir).sort()) {
    const raw = new Uint8Array(readFileSync(join(corpusDir, name)))
    let packed = raw.length
    let ok = false
    try {
      const out = codec.compress(raw.slice())
      if (!(out instanceof Uint8Array)) throw new Error('compress() must return a Uint8Array')
      const back = codec.decompress(out.slice())
      ok = back instanceof Uint8Array && back.length === raw.length && back.every((byte, i) => byte === raw[i])
      packed = ok ? out.length : raw.length // a file that does not come back counts as stored raw
    } catch (error) {
      files.push({ name, raw: raw.length, packed: raw.length, ok: false, error: String(error?.message ?? error).slice(0, 200) })
      continue
    }
    files.push({ name, raw: raw.length, packed, ok })
  }
  return { files, ms: performance.now() - start }
}

export const bitsPerByte = (raw, packed) => (8 * packed) / raw
