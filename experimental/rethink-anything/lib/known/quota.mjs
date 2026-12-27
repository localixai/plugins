// GitHub allows an account 30 searches a minute, 10 of code, whoever asks. Agents that search side by
// side share one queue: each appends its request to a file and reads back its place in it. The file is
// the order, so everybody computes the same start times, with no lock, and sleeps once until its own.

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MINUTE = 60_000
const BUCKET = 10 * MINUTE
/** A little under what GitHub allows: the person's own searches count too. */
export const LIMITS = { search: 27, code: 9 }

/** The start time of every request, in the order of the queue: at most `limit` in any minute. */
export function starts(asked, limit) {
  const at = []
  asked.forEach((time, i) => at.push(Math.max(time, i ? at[i - 1] : 0, i >= limit ? at[i - limit] + MINUTE : 0)))
  return at
}

const lines = (file) => {
  try { return readFileSync(file, 'utf8').split('\n').filter(Boolean) } catch { return [] }
}

/** Takes a place in the queue of `kind`; how many milliseconds to wait for it. */
export function place(dir, kind, now = Date.now(), id = `${process.pid}-${Math.random()}`) {
  mkdirSync(dir, { recursive: true })
  const file = (bucket) => join(dir, `${kind}-${bucket}.queue`)
  const bucket = Math.floor(now / BUCKET)
  appendFileSync(file(bucket), `${now} ${id}\n`)
  const queue = [...lines(file(bucket - 1)), ...lines(file(bucket))]
  const at = starts(queue.map((line) => Number(line.split(' ')[0])), LIMITS[kind])
  return Math.max(0, at[queue.findIndex((line) => line.endsWith(` ${id}`))] - now)
}
