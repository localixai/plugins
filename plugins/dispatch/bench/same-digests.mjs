// Whether a change to how transcripts are read keeps every digest the same: each transcript of the
// last days is read by another copy of the plugin (the code before the change) and by this one, and
// the two digests are compared. Prints the time each took.
//
//   git archive <commit> plugins/dispatch | tar -x -C /tmp/before
//   node bench/same-digests.mjs /tmp/before/plugins/dispatch [days, 5]
//
// Transcripts written to in the last two minutes are left out: they may grow between the reads.
import { fileURLToPath } from 'node:url'

const [before, days = '5'] = process.argv.slice(2)
if (!before) throw new Error('give the folder of the other copy: bench/same-digests.mjs <plugin dir> [days]')
const load = async (root) => ({
  index: await import(`${root}/lib/index.mjs`),
  digest: await import(`${root}/lib/digest.mjs`),
  paths: await import(`${root}/lib/paths.mjs`),
})
const A = await load(before)
const B = await load(fileURLToPath(new URL('..', import.meta.url)))
const now = Date.now()
const since = now - Number(days) * 864e5
const list = B.index.transcripts(B.paths.configDir(), since).filter((t) => t.mtime >= since && now - t.mtime > 120e3)

// The fields both copies keep: a field only the new one adds (a cached sum) is not a difference.
const shared = (a, b) => Object.fromEntries(Object.keys(a).filter((k) => k in b).map((k) => [k, a[k]]))
const time = { a: 0, b: 0 }
let bytes = 0
const differ = []
for (const t of list) {
  let s = performance.now()
  const da = A.digest.emptyDigest(t.kind)
  const ea = A.index.readInto(t.path, da)
  time.a += performance.now() - s
  s = performance.now()
  const db = B.digest.emptyDigest(t.kind)
  const eb = B.index.readInto(t.path, db)
  time.b += performance.now() - s
  bytes += eb
  const sa = A.digest.settle(da)
  const sb = B.digest.settle(db)
  if (ea !== eb || JSON.stringify(shared(sa, sb)) !== JSON.stringify(shared(sb, sa))) differ.push(t.path)
}
console.log(`${list.length} transcripts, ${(bytes / 1e6).toFixed(0)} MB: before ${(time.a / 1000).toFixed(1)} s, now ${(time.b / 1000).toFixed(1)} s; ${differ.length} digests differ`)
for (const p of differ.slice(0, 5)) console.log(`  ${p}`)
process.exit(differ.length ? 1 : 0)
