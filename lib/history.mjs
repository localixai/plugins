// Daily totals kept in <config>/tokendoctor/history.jsonl, one JSON row per finished day, so the
// trend outlives Claude Code's transcript cleanup (cleanupPeriodDays, 30 by default).
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { localDay, localDayBack, startOfDay } from './requests.mjs'
import { daily, loadSessions } from './sessions.mjs'

const MAX_BACKFILL_DAYS = 30
/** Claude Code's `cleanupPeriodDays` where settings do not say: transcripts older than this are deleted. */
const DEFAULT_CLEANUP_DAYS = 30

export const historyPath = (configDir) => join(configDir, 'tokendoctor', 'history.jsonl')

// Rows by date; a date written twice (two sessions starting at once) keeps the last row.
export function readHistory(configDir) {
  const path = historyPath(configDir)
  if (!existsSync(path)) return []
  const byDate = new Map()
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line) continue
    try {
      const row = JSON.parse(line)
      if (row.date) byDate.set(row.date, row)
    } catch {}
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

// Rows written before 0.5.1 are in input-token equivalents, not dollars. Each such day whose
// transcripts are still on disk is measured again in dollars; a day whose transcripts Claude Code has
// cleaned up stays as it was, marked `unit: 'ie'`, and shows no cost. The old file is kept beside it.
export function migrateHistory(configDir, now = new Date()) {
  const rows = readHistory(configDir)
  const old = rows.filter((r) => r.unit !== 'usd' && r.unit !== 'ie')
  if (!old.length) return 0
  const days = Math.ceil((now - new Date(`${old[0].date}T00:00:00`)) / 864e5) + 1
  const fresh = new Map(daily(loadSessions(configDir, { days })).map((r) => [r.date, r]))
  const path = historyPath(configDir)
  copyFileSync(path, `${path}.before-0.5.1`)
  const out = rows.map((r) => (r.unit === 'usd' || r.unit === 'ie' ? r : fresh.get(r.date) ?? { ...r, unit: 'ie' }))
  writeFileSync(path, out.map((r) => JSON.stringify(r) + '\n').join(''))
  return old.length
}

// A day is recorded only when all of it lies inside what was read and what is still on disk: the load
// reaches MAX_BACKFILL_DAYS + 1 days back, and Claude Code deletes transcripts after `cleanupDays`,
// so a day that began further back than either may be partial. Local time, as the day keys are.
export const recordable = (date, now = new Date(), reach = MAX_BACKFILL_DAYS) => now - startOfDay(date) <= reach * 864e5

// Appends every finished day not yet recorded, at most MAX_BACKFILL_DAYS back. Today is left out
// because it is still running. Returns the dates written.
export function recordHistory(configDir, now = new Date()) {
  const today = localDay(now)
  migrateHistory(configDir, now)
  const known = new Set(readHistory(configDir).map((r) => r.date))
  const reach = Math.min(MAX_BACKFILL_DAYS, cleanupDays(configDir))
  const rows = daily(loadSessions(configDir, { days: MAX_BACKFILL_DAYS + 1 })).filter(
    (r) => r.date < today && !known.has(r.date) && recordable(r.date, now, reach),
  )
  if (!rows.length) return []
  mkdirSync(join(configDir, 'tokendoctor'), { recursive: true })
  appendFileSync(historyPath(configDir), rows.map((r) => JSON.stringify(r) + '\n').join(''))
  return rows.map((r) => r.date)
}

/** Claude Code's `cleanupPeriodDays` in the user's settings, else its default. */
export function cleanupDays(configDir) {
  try {
    const n = JSON.parse(readFileSync(join(configDir, 'settings.json'), 'utf8')).cleanupPeriodDays
    if (Number.isInteger(n) && n > 0) return n
  } catch {}
  return DEFAULT_CLEANUP_DAYS
}

// Recorded days plus live transcripts. For a date in both the transcripts win, unless the day is
// within reach of Claude Code's cleanup: it deletes a transcript by the time of its last write, so a
// day that starts before the cleanup period's edge may have lost some of its sessions, and the
// recorded total (made while they were all there) is the whole one. A recorded row from before 0.5.1
// has no dollars, so it never wins.
export function trend(configDir, days, now = Date.now()) {
  // A day longer, so the first day counts from its midnight, not from this hour of it.
  const live = daily(loadSessions(configDir, { days: days + 1 }))
  const edge = now - cleanupDays(configDir) * 864e5
  const recorded = new Map(readHistory(configDir).map((r) => [r.date, r]))
  const cutoff = localDayBack(days, now)
  const merged = live.map((r) => {
    const kept = recorded.get(r.date)
    return kept?.unit === 'usd' && startOfDay(r.date) < edge ? kept : r
  })
  const liveDates = new Set(live.map((r) => r.date))
  const old = [...recorded.values()].filter((r) => !liveDates.has(r.date))
  return [...old, ...merged].filter((r) => r.date >= cutoff).sort((a, b) => (a.date < b.date ? -1 : 1))
}
