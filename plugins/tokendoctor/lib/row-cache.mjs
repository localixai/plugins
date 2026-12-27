// What was read of each transcript, kept, so that a report reads again only the ones that changed since.
// A month of heavy use is gigabytes of transcripts, and nearly all of them are finished.
//
// Kept are the rows of lib/transcript.mjs: figures, times, ids, tool names, file paths; no message text and
// no command. They lie in <config>/tokendoctor/rows, for the person's eyes only, in the folders of
// <config>/projects, and go when their transcript goes. Nothing depends on them: one that is missing,
// broken or cannot be written costs the time of reading the transcript.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { readRows } from './transcript.mjs'

/** A transcript below this many bytes is read faster than its rows are found. */
const WORTH = 128 << 10
const END = '.gz'

export const rowsFolder = (configDir) => join(configDir, 'tokendoctor', 'rows')

// Rows made by other code are not the rows this code would make.
const code = createHash('sha256')
for (const file of ['transcript.mjs', 'reads.mjs']) code.update(readFileSync(new URL(file, import.meta.url)))
const MADE_BY = code.digest('hex').slice(0, 16)

/** What tells one state of a file from another: any write changes its size or one of its times. */
const stateOf = (st) => `${MADE_BY} ${st.ino} ${st.size} ${st.mtimeMs} ${st.ctimeMs}`

function recall(path, state) {
  try {
    const text = gunzipSync(readFileSync(path)).toString('utf8')
    const end = text.indexOf('\n')
    return text.slice(0, end) === state ? JSON.parse(text.slice(end + 1)) : undefined
  } catch {
    return undefined
  }
}

// Written beside its place and moved there, so that a report running at the same time never sees half of
// it, and a link at that place is replaced and not followed.
function keep(path, state, rows) {
  const draft = `${path}.${process.pid}`
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    writeFileSync(draft, gzipSync(`${state}\n${JSON.stringify(rows)}`, { level: 1 }), { mode: 0o600, flag: 'wx' })
    renameSync(draft, path)
  } catch {
    rmSync(draft, { force: true })
  }
}

/** Removes what is kept of transcripts that are gone, and drafts a stopped report left. */
function forget(folder, projects) {
  let left = 0
  let entries
  try {
    entries = readdirSync(folder, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const e of entries) {
    const path = join(folder, e.name)
    const from = join(projects, e.name)
    if (e.isDirectory()) left += forget(path, from)
    else if (e.name.endsWith(END) && statSync(from.slice(0, -END.length), { throwIfNoEntry: false })) left++
    else if (e.name.endsWith(END) || !isRunning(e.name)) rmSync(path, { force: true })
    else left++
  }
  if (!left) {
    try {
      rmdirSync(folder)
    } catch {}
  }
  return left
}

// Whether the process that a draft is named after still runs.
function isRunning(name) {
  try {
    return process.kill(Number(name.slice(name.lastIndexOf('.') + 1)), 0)
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/** `readRows` for the transcripts under <configDir>/projects, from what was kept where the file is as it was. */
export function rowReader(configDir) {
  const projects = join(configDir, 'projects')
  const folder = rowsFolder(configDir)
  forget(folder, projects)
  return (path) => {
    // Before the reading: what is written meanwhile makes the kept rows out of date, never wrong.
    const st = statSync(path)
    if (st.size < WORTH) return readRows(path)
    const place = join(folder, relative(projects, path)) + END
    const state = stateOf(st)
    const known = recall(place, state)
    if (known) return known
    const rows = readRows(path)
    keep(place, state, rows)
    return rows
  }
}
